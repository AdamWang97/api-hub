import type { BalanceResult } from './deepseek';
import { fetchDeepSeekBalance } from './deepseek';
import { fetchMiniMaxBalance } from './minimax';

export type { BalanceResult };

const FETCHERS: Record<string, (apiKey: string) => Promise<BalanceResult | null>> = {
  deepseek: fetchDeepSeekBalance,
  minimax: fetchMiniMaxBalance,
};

export function getSupportedPlatforms(): string[] {
  return Object.keys(FETCHERS);
}

export function hasFetcher(platform: string): boolean {
  return platform in FETCHERS;
}

export async function fetchBalance(platform: string, apiKey: string): Promise<BalanceResult | null> {
  const fetcher = FETCHERS[platform.toLowerCase()];
  if (!fetcher) return null;
  return fetcher(apiKey);
}
