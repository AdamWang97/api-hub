import type { BalanceResult } from './deepseek';

export async function fetchMiniMaxBalance(apiKey: string): Promise<BalanceResult | null> {
  try {
    const res = await fetch('https://api.minimax.chat/v1/balance', {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const balance = Number(data.data?.balance ?? data.balance ?? 0);
    const totalUsed = data.data?.total_used ?? data.total_used ?? undefined;
    const currency = data.data?.currency ?? data.currency ?? 'CNY';
    return { balance, currency: currency === 'USD' ? 'USD' : 'CNY', total_used: totalUsed, raw: data };
  } catch {
    return null;
  }
}
