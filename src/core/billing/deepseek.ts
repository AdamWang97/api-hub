export interface BalanceResult {
  balance: number;
  currency: string;
  total_used?: number;
  raw?: any;
}

export async function fetchDeepSeekBalance(apiKey: string): Promise<BalanceResult | null> {
  try {
    const res = await fetch('https://api.deepseek.com/user/balance', {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const infos: any[] = data.balance_infos ?? [];
    let totalBalance = 0;
    for (const info of infos) {
      totalBalance += Number(info.total_balance ?? 0);
    }
    return { balance: totalBalance, currency: 'CNY', raw: data };
  } catch {
    return null;
  }
}
