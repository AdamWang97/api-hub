'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface ApiItem {
  id: string; platform: string; slug: string; status: string; base_url: string | null;
  notes: string | null; component: string | null; project_id: string;
  credentialCount: number; endpointCount: number; usageCount: number;
  project: { id: string; name: string; path: string } | null;
  balance: { balance: number; currency: string; queried_at: string } | null;
}

interface Stats { totalApis: number; paidApis: number; monthlyCost: number; totalProjects: number; }

const COLORS: Record<string, { bg: string; text: string; abbr: string }> = {
  DeepSeek: { bg: 'bg-blue-600/20', text: 'text-blue-400', abbr: 'DS' },
  MiniMax: { bg: 'bg-purple-600/20', text: 'text-purple-400', abbr: 'MM' },
  '网易云音乐': { bg: 'bg-red-600/20', text: 'text-red-400', abbr: '网' },
  OpenAI: { bg: 'bg-green-600/20', text: 'text-green-400', abbr: 'OA' },
  Stripe: { bg: 'bg-indigo-600/20', text: 'text-indigo-400', abbr: 'ST' },
  Anthropic: { bg: 'bg-amber-600/20', text: 'text-amber-400', abbr: 'AN' },
};

function getColor(platform: string) {
  return COLORS[platform] || { bg: 'bg-gray-600/20', text: 'text-gray-400', abbr: platform[0] };
}

function fmtBalance(b: number, currency: string) {
  const symbol = currency === 'USD' ? '$' : '¥';
  return `${symbol}${b.toFixed(2)}`;
}

export default function OverviewPage() {
  const [apis, setApis] = useState<ApiItem[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string; path: string }[]>([]);
  const [stats, setStats] = useState<Stats>({ totalApis: 0, paidApis: 0, monthlyCost: 0, totalProjects: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/full-apis').then(r => r.json()).then(data => {
      setApis(data.apis || []);
      setProjects(data.projects || []);
      setStats(data.stats || { totalApis: 0, paidApis: 0, monthlyCost: 0, totalProjects: 0 });
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-8 text-gray-500">加载中...</div>;
  }

  const grouped = projects.map(p => ({
    ...p,
    apis: apis.filter(a => a.project_id === p.id),
  }));

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white mb-1">API 总览</h1>
        <p className="text-gray-500 text-sm">管理你所有项目中的第三方 API</p>
      </div>

      <div className="grid grid-cols-4 gap-4 mb-8">
        {[
          { label: 'API 平台', value: stats.totalApis },
          { label: '付费平台', value: stats.paidApis },
          { label: '本月花费', value: `$${stats.monthlyCost.toFixed(2)}` },
          { label: '涉及项目', value: stats.totalProjects },
        ].map(s => (
          <div key={s.label} className="bg-[#13121f] rounded-xl p-4 border border-[#1e1b2e]">
            <div className="text-gray-500 text-xs mb-1">{s.label}</div>
            <div className="text-2xl font-bold text-white">{s.value}</div>
          </div>
        ))}
      </div>

      <div className="flex gap-3 mb-6">
        <button className="bg-indigo-600 hover:bg-indigo-500 text-white text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition">
          ⊞ 扫描项目
        </button>
        <button className="bg-[#1e1b2e] hover:bg-[#2d2b3d] text-gray-300 text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition border border-[#2d2b3d]">
          + 手动添加
        </button>
      </div>

      {grouped.map(group => (
        <div key={group.id} className="mb-8">
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4">{group.name}</h2>
          <div className="grid grid-cols-3 gap-4">
            {group.apis.map(api => {
              const c = getColor(api.platform);
              return (
                <Link key={api.id} href={`/api-detail/${api.slug}`}
                  className="bg-[#13121f] rounded-xl p-5 border border-[#1e1b2e] hover:border-[#2d2b3d] hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/20 transition-all">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 ${c.bg} rounded-lg flex items-center justify-center ${c.text} font-bold text-sm`}>{c.abbr}</div>
                      <div>
                        <div className="font-semibold text-white">{api.platform}</div>
                        <div className="text-xs text-gray-500">{api.endpointCount} 个接口</div>
                      </div>
                    </div>
                    <span className="w-2 h-2 rounded-full bg-green-400" />
                  </div>
                  <div className="text-xs text-gray-400 mb-3 line-clamp-2">{api.notes || '—'}</div>
                  {api.balance && (
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs text-gray-500">余额</div>
                        <div className={`text-sm font-semibold ${api.balance.balance > 10 ? 'text-green-400' : api.balance.balance > 0 ? 'text-yellow-400' : 'text-red-400'}`}>
                          {fmtBalance(api.balance.balance, api.balance.currency)}
                        </div>
                      </div>
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}

      {apis.length === 0 && (
        <div className="text-center py-20 text-gray-500">
          <div className="text-4xl mb-4">📭</div>
          <div>还没有 API 数据</div>
          <div className="text-sm mt-2">点击「扫描项目」或「手动添加」开始</div>
        </div>
      )}
    </div>
  );
}
