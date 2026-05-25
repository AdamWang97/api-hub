import { NextResponse } from 'next/server';
import { ApiManager } from '@/lib/core';

export async function GET() {
  try {
    const mgr = new ApiManager();
    const apis = await mgr.listApis();
    return NextResponse.json(apis.map((a) => ({ platform: a.platform, slug: a.slug })));
  } catch {
    return NextResponse.json([]);
  }
}
