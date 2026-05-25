import { NextResponse } from 'next/server';
import { ApiManager } from '@/lib/core';

export async function GET() {
  try {
    const mgr = new ApiManager();
    const [apis, projects, stats, balances] = await Promise.all([
      mgr.listApis(),
      mgr.listProjects(),
      mgr.getStats(),
      mgr.getAllLatestBalances(),
    ]);
    const enriched = await Promise.all(
      apis.map(async (api) => {
        const [creds, eps, usage] = await Promise.all([
          mgr.getCredentials(api.id),
          mgr.getEndpoints(api.id),
          mgr.getUsage(api.id),
        ]);
        const project = projects.find((p) => p.id === api.project_id);
        const balance = balances.get(api.id) ?? null;
        return { ...api, project, credentialCount: creds.length, endpointCount: eps.length, usageCount: usage.length, balance };
      })
    );
    return NextResponse.json({ apis: enriched, projects, stats });
  } catch (e: any) {
    return NextResponse.json({ apis: [], projects: [], stats: { totalApis: 0, paidApis: 0, monthlyCost: 0, totalProjects: 0 }, error: e.message });
  }
}
