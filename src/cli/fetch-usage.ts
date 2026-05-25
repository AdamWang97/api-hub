import { ApiManager } from '../core/api-manager';
import { fetchBalance, hasFetcher, getSupportedPlatforms } from '../core/billing/index';

const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';

function fmtMoney(amount: number, currency: string): string {
  return currency === 'USD' ? `$${amount.toFixed(2)}` : `¥${amount.toFixed(2)}`;
}

async function main() {
  const platform = process.argv[2]?.toLowerCase();
  const supported = getSupportedPlatforms();

  if (platform === '--help' || platform === '-h') {
    console.log(`用法: npx tsx src/cli/fetch-usage.ts [平台名]`);
    console.log(`  不带参数: 查询所有支持的平台`);
    console.log(`  支持的平台: ${supported.join(', ')}`);
    return;
  }

  const mgr = new ApiManager();
  const apis = await mgr.listApis();

  if (apis.length === 0) {
    console.log(`${YELLOW}数据库中没有 API 记录。先运行 scan-project 扫描项目。${RESET}`);
    return;
  }

  const targets = platform
    ? apis.filter(a => a.platform.toLowerCase() === platform)
    : apis;

  if (targets.length === 0) {
    console.log(`${YELLOW}没有匹配的 API 记录。${RESET}`);
    return;
  }

  console.log(`${CYAN}查询余额中...${RESET}\n`);

  for (const api of targets) {
    const platLower = api.platform.toLowerCase();

    if (!hasFetcher(platLower)) {
      console.log(`${DIM}— ${api.platform} (${api.slug}) — 不支持余额查询${RESET}`);
      continue;
    }

    const creds = await mgr.getCredentials(api.id);
    const apiKeyCred = creds.find(c => c.key.toLowerCase().includes('api_key') || c.key.toLowerCase() === 'authorization');

    if (!apiKeyCred) {
      console.log(`${YELLOW}⚠ ${api.platform} (${api.slug}) — 未找到 API Key 凭证${RESET}`);
      continue;
    }

    const result = await fetchBalance(platLower, apiKeyCred.value);

    if (!result) {
      console.log(`${YELLOW}⚠ ${api.platform} (${api.slug}) — 查询失败${RESET}`);
      continue;
    }

    await mgr.addBalanceSnapshot(api.id, {
      balance: result.balance,
      currency: result.currency,
      total_used: result.total_used,
      raw_response: JSON.stringify(result.raw),
    });

    const usedStr = result.total_used != null ? `  已用: ${fmtMoney(result.total_used, result.currency)}` : '';
    console.log(`${GREEN}💰 ${api.platform} — 余额: ${fmtMoney(result.balance, result.currency)}${RESET}${usedStr}`);
  }

  console.log(`\n${GREEN}查询完成。${RESET}`);
}

main().catch(err => {
  console.error(`\x1b[31m错误: ${err.message}\x1b[0m`);
  process.exit(1);
});
