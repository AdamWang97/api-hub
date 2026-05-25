import { NextResponse } from 'next/server';
import { ApiManager } from '@/lib/core';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get('slug');
  if (!slug) return NextResponse.json({ error: 'slug required' }, { status: 400 });

  try {
    const mgr = new ApiManager();
    const data = await mgr.getApiFull(slug);
    if (!data) return NextResponse.json({ error: 'not found' }, { status: 404 });
    const balance = await mgr.getLatestBalance(data.api.id);
    return NextResponse.json({ ...data, balance });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
