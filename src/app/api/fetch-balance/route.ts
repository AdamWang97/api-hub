import { NextResponse } from 'next/server';
import { ApiManager } from '@/lib/core';
import { fetchBalance, hasFetcher } from '@/lib/core';

export async function POST(request: Request) {
  try {
    const { slug } = await request.json();
    if (!slug) return NextResponse.json({ error: 'slug required' }, { status: 400 });

    const mgr = new ApiManager();
    const api = await mgr.getApiBySlug(slug);
    if (!api) return NextResponse.json({ error: 'API not found' }, { status: 404 });

    const platLower = api.platform.toLowerCase();
    if (!hasFetcher(platLower)) {
      return NextResponse.json({ error: `${api.platform} 不支持余额查询` }, { status: 400 });
    }

    const creds = await mgr.getCredentials(api.id);
    const apiKeyCred = creds.find(c => c.key.toLowerCase().includes('api_key') || c.key.toLowerCase() === 'authorization');
    if (!apiKeyCred) {
      return NextResponse.json({ error: '未找到 API Key 凭证' }, { status: 400 });
    }

    const result = await fetchBalance(platLower, apiKeyCred.value);
    if (!result) {
      return NextResponse.json({ error: '查询失败，请检查 API Key 是否有效' }, { status: 502 });
    }

    const snapshot = await mgr.addBalanceSnapshot(api.id, {
      balance: result.balance,
      currency: result.currency,
      total_used: result.total_used,
      raw_response: JSON.stringify(result.raw),
    });

    return NextResponse.json({ balance: snapshot });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
