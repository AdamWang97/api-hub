import * as fs from 'fs';
import { ApiManager } from '../core/api-manager';
import { scanProject, type DiscoveredApi } from '../core/scanner';

const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const RED = '\x1b[31m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20);
}

function maskKey(value: string): string {
  if (value.length <= 12) return value;
  return value.slice(0, 6) + '...' + value.slice(-4);
}

async function syncToDb(result: ReturnType<typeof scanProject>) {
  const mgr = new ApiManager();

  // Find or create project
  const projects = await mgr.listProjects();
  let project = projects.find(p => p.path === result.projectPath || p.name === result.projectName);
  if (!project) {
    project = await mgr.addProject(result.projectName, result.projectPath);
  }

  const existingApis = await mgr.listApis(project.id);
  const projectSlug = slugify(result.projectName);

  const report: { api: DiscoveredApi; status: 'new' | 'exists'; newCreds: number; newEps: number }[] = [];

  for (const discovered of result.apis) {
    const apiSlug = `${discovered.slug}-${projectSlug}`;
    // Match by exact slug or any slug starting with the platform slug under this project
    let api = existingApis.find(a => a.slug === apiSlug);
    if (!api) {
      api = existingApis.find(a => a.slug.startsWith(discovered.slug + '-'));
    }
    let newCreds = 0;
    let newEps = 0;

    if (!api) {
      api = await mgr.addApi({
        project_id: project.id,
        platform: discovered.platform,
        slug: apiSlug,
        status: '使用中',
        base_url: discovered.baseUrl,
        auth_type: discovered.authType,
        doc_url: discovered.docUrl,
        notes: discovered.notes || null,
        component: null,
      });
    }

    // Add credentials
    const existingCreds = await mgr.getCredentials(api.id);
    for (const cred of discovered.credentials) {
      if (!existingCreds.find(c => c.key === cred.key)) {
        await mgr.addCredential(api.id, cred.key, cred.value, cred.label);
        newCreds++;
      }
    }

    // Add endpoints
    const existingEps = await mgr.getEndpoints(api.id);
    for (const ep of discovered.endpoints) {
      if (!existingEps.find(e => e.method === ep.method && e.path === ep.path)) {
        await mgr.addEndpoint(api.id, ep.method, ep.path, ep.purpose || null);
        newEps++;
      }
    }

    report.push({ api: discovered, status: api ? 'exists' : 'new', newCreds, newEps });
  }

  return report;
}

async function pruneStaleProjects() {
  const mgr = new ApiManager();
  const projects = await mgr.listProjects();
  const removed: string[] = [];

  for (const project of projects) {
    if (!fs.existsSync(project.path)) {
      await mgr.removeProject(project.id);
      removed.push(project.name);
    }
  }
  return removed;
}

async function main() {
  const args = process.argv.slice(2);

  // Prune mode: check and remove projects whose folder no longer exists
  if (args[0] === '--prune') {
    const removed = await pruneStaleProjects();
    if (removed.length === 0) {
      console.log(`${GREEN}✅ 所有项目文件夹均存在，无需清理。${RESET}`);
    } else {
      console.log(`${RED}已清理 ${removed.length} 个失效项目：${RESET}`);
      for (const name of removed) {
        console.log(`  🗑️ ${name}`);
      }
    }
    return;
  }

  const targetPath = args[0];
  if (!targetPath) {
    console.error(`${YELLOW}用法:${RESET}`);
    console.error(`  npx tsx src/cli/scan-project.ts <项目路径>     扫描并同步`);
    console.error(`  npx tsx src/cli/scan-project.ts --prune        清理已删除的项目`);
    process.exit(1);
  }

  // Auto-prune before scanning
  const removed = await pruneStaleProjects();
  if (removed.length > 0) {
    console.log(`${RED}已清理 ${removed.length} 个失效项目：${RESET}`);
    for (const name of removed) {
      console.log(`  🗑️ ${name}`);
    }
    console.log();
  }

  console.log(`${CYAN}扫描中: ${targetPath}${RESET}\n`);

  const result = scanProject(targetPath);

  if (result.apis.length === 0 && result.skipped.length === 0) {
    console.log(`${YELLOW}未发现第三方 API 调用。${RESET}`);
    return;
  }

  // Sync to DB
  const report = await syncToDb(result);

  // Print report
  console.log(`${GREEN}扫描完成！项目：${result.projectName}${RESET}\n`);

  for (const item of report) {
    const icon = item.status === 'new' ? '🆕' : '✅';
    const statusText = item.status === 'new' ? '新增' : '已存在';
    console.log(`${icon} ${item.api.platform} — ${statusText}`);

    for (const cred of item.api.credentials) {
      console.log(`  凭证: ${cred.key} = ${DIM}${maskKey(cred.value)}${RESET}`);
    }
    if (item.newCreds > 0) {
      console.log(`  ${GREEN}+${item.newCreds} 个新凭证已写入${RESET}`);
    }

    for (const ep of item.api.endpoints) {
      console.log(`  接口: ${ep.method} ${ep.path}`);
    }
    if (item.newEps > 0) {
      console.log(`  ${GREEN}+${item.newEps} 个新接口已写入${RESET}`);
    }
    console.log();
  }

  if (result.skipped.length > 0) {
    console.log(`${YELLOW}跳过（内部地址）:${RESET}`);
    for (const s of result.skipped) {
      console.log(`  - ${s}`);
    }
  }
}

main().catch(err => {
  console.error(`\x1b[31m错误: ${err.message}\x1b[0m`);
  process.exit(1);
});
