'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';

interface PageData {
  api: any; credentials: any[]; endpoints: any[]; usage: any[]; project: any;
  balance: { balance: number; currency: string; queried_at: string } | null;
}

const METHOD_COLORS: Record<string, string> = {
  GET: 'bg-emerald-900/50 text-emerald-300',
  POST: 'bg-blue-900/50 text-blue-300',
  PUT: 'bg-amber-900/50 text-amber-300',
  DELETE: 'bg-red-900/50 text-red-300',
};

export default function ApiDetailPage() {
  const params = useParams();
  const slug = params.slug as string;
  const [data, setData] = useState<PageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState<string | null>(null);
  const [tab, setTab] = useState<'info' | 'usage'>('info');
  const [refreshing, setRefreshing] = useState(false);

  const loadData = () => {
    fetch(`/api/api-detail?slug=${slug}`).then(r => r.json()).then(d => {
      setData(d);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => { loadData(); }, [slug]);

  const refreshBalance = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/fetch-balance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug }),
      });
      const result = await res.json();
      if (result.balance) {
        setData(prev => prev ? { ...prev, balance: result.balance } : prev);
      }
    } catch { /* ignore */ }
    setRefreshing(false);
  };

  const copy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  if (loading) return <div className="p-8 text-gray-500">加载中...</div>;
  if (!data?.api) return <div className="p-8 text-gray-500">API 未找到</div>;

  const { api, credentials, endpoints, usage, project, balance } = data;
  const hasUsage = usage && usage.length > 0;

  return (
    <div className="p-8">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500 mb-6">
        <Link href="/" className="hover:text-gray-300">总览</Link>
        <span>›</span>
        <span className="text-white">{api.platform}</span>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-indigo-600/20 rounded-xl flex items-center justify-center text-indigo-400 font-bold text-xl">{api.platform[0]}</div>
          <div>
            <h1 className="text-2xl font-bold text-white">{api.platform} API</h1>
            <div className="flex items-center gap-3 mt-1">
              <span className="text-xs px-2 py-0.5 rounded-full bg-green-900/50 text-green-400">{api.status}</span>
              {project && <span className="text-sm text-gray-500">{project.name}</span>}
            </div>
          </div>
        </div>
        {api.doc_url && (
          <a href={api.doc_url} target="_blank" rel="noopener noreferrer"
            className="bg-[#1e1b2e] text-gray-300 text-sm px-3 py-1.5 rounded-lg border border-[#2d2b3d] hover:bg-[#2d2b3d]">文档 ↗</a>
        )}
      </div>

      {/* Tabs */}
      <div className="border-b border-[#1e1b2e] flex gap-6 mb-6">
        <button onClick={() => setTab('info')} className={`text-sm pb-3 ${tab === 'info' ? 'text-white border-b-2 border-indigo-500' : 'text-gray-500'}`}>基本信息</button>
        <button onClick={() => setTab('usage')} className={`text-sm pb-3 ${tab === 'usage' ? 'text-white border-b-2 border-indigo-500' : 'text-gray-500'}`}>用量 & 计费</button>
      </div>

      {/* Info Tab */}
      {tab === 'info' && (
        <div className="grid grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-semibold text-gray-400 mb-3">基本信息</h3>
            <div className="bg-[#13121f] rounded-xl border border-[#1e1b2e] overflow-hidden">
              <table className="w-full text-sm">
                <tbody>
                  {[
                    ['平台', api.platform],
                    ['Base URL', api.base_url],
                    ['认证', api.auth_type],
                    ['备注', api.notes],
                  ].filter(([, v]) => v).map(([k, v]) => (
                    <tr key={k} className="border-b border-[#1e1b2e] last:border-0">
                      <td className="px-4 py-3 text-gray-500 w-24">{k}</td>
                      <td className="px-4 py-3 text-white font-mono text-xs break-all">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3 className="text-sm font-semibold text-gray-400 mt-6 mb-3">凭证与配置</h3>
            <div className="bg-[#13121f] rounded-xl border border-[#1e1b2e] overflow-hidden">
              {credentials.map((c: any) => (
                <div key={c.id} className="flex items-center justify-between px-4 py-3 border-b border-[#1e1b2e] last:border-0 group">
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500 text-xs">{c.label}</span>
                    <code className="text-xs text-gray-400 bg-[#1e1b2e] px-1.5 py-0.5 rounded">{c.key}</code>
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="text-xs text-green-400 max-w-[200px] truncate">{c.value}</code>
                    <button onClick={() => copy(c.value, c.id)} className="text-xs text-gray-500 hover:text-white opacity-0 group-hover:opacity-100 transition">
                      {copied === c.id ? '✓' : '📋'}
                    </button>
                  </div>
                </div>
              ))}
              {credentials.length === 0 && <div className="px-4 py-3 text-gray-500 text-sm">无凭证</div>}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-gray-400 mb-3">调用的接口</h3>
            <div className="space-y-2">
              {endpoints.map((ep: any) => (
                <div key={ep.id} className="bg-[#13121f] rounded-xl border border-[#1e1b2e] p-4">
                  <div className="flex items-center gap-3 mb-2">
                    <span className={`text-xs px-2 py-0.5 rounded font-semibold ${METHOD_COLORS[ep.method] || 'bg-gray-800 text-gray-300'}`}>{ep.method}</span>
                    <code className="text-sm text-white">{ep.path}</code>
                  </div>
                  {ep.purpose && <p className="text-xs text-gray-400">{ep.purpose}</p>}
                  {ep.params_json && (() => {
                    try {
                      const params = JSON.parse(ep.params_json);
                      return (
                        <table className="w-full mt-2 text-xs">
                          <thead><tr className="text-gray-500"><th className="text-left py-1">参数</th><th className="text-left py-1">类型</th><th className="text-left py-1">必填</th><th className="text-left py-1">说明</th></tr></thead>
                          <tbody className="text-gray-300">
                            {params.map((p: any) => (
                              <tr key={p.name}><td className="py-0.5 font-mono">{p.name}</td><td className="py-0.5">{p.type}</td><td className="py-0.5">{p.required ? '是' : '否'}</td><td className="py-0.5">{p.desc}</td></tr>
                            ))}
                          </tbody>
                        </table>
                      );
                    } catch { return null; }
                  })()}
                </div>
              ))}
              {endpoints.length === 0 && <div className="text-gray-500 text-sm">无接口记录</div>}
            </div>
          </div>
        </div>
      )}

      {/* Usage Tab */}
      {tab === 'usage' && (
        <div>
          {/* Balance Section */}
          <div className="bg-[#13121f] rounded-xl border border-[#1e1b2e] p-5 mb-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-gray-400">账户余额</h3>
              <button onClick={refreshBalance} disabled={refreshing}
                className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs px-3 py-1.5 rounded-lg transition">
                {refreshing ? '查询中...' : '刷新余额'}
              </button>
            </div>
            {balance ? (
              <div className="flex items-center gap-8">
                <div>
                  <div className="text-xs text-gray-500 mb-1">当前余额</div>
                  <div className={`text-3xl font-bold ${balance.balance > 10 ? 'text-green-400' : balance.balance > 0 ? 'text-yellow-400' : 'text-red-400'}`}>
                    {balance.currency === 'USD' ? '$' : '¥'}{balance.balance.toFixed(2)}
                  </div>
                </div>
                <div className="text-xs text-gray-500">
                  查询于 {new Date(balance.queried_at).toLocaleString('zh-CN')}
                </div>
              </div>
            ) : (
              <div className="text-gray-500 text-sm">暂无余额数据，点击「刷新余额」查询</div>
            )}
          </div>

          {/* Usage Records */}
          {hasUsage ? (
            <>
              <div className="grid grid-cols-3 gap-4 mb-6">
                <div className="bg-[#13121f] rounded-xl p-4 border border-[#1e1b2e]">
                  <div className="text-gray-500 text-xs mb-1">总花费</div>
                  <div className="text-2xl font-bold text-white">${usage.reduce((s: number, u: any) => s + (u.cost || 0), 0).toFixed(2)}</div>
                </div>
                <div className="bg-[#13121f] rounded-xl p-4 border border-[#1e1b2e]">
                  <div className="text-gray-500 text-xs mb-1">总请求数</div>
                  <div className="text-2xl font-bold text-white">{usage.reduce((s: number, u: any) => s + (u.requests || 0), 0).toLocaleString()}</div>
                </div>
                <div className="bg-[#13121f] rounded-xl p-4 border border-[#1e1b2e]">
                  <div className="text-gray-500 text-xs mb-1">记录天数</div>
                  <div className="text-2xl font-bold text-white">{usage.length}</div>
                </div>
              </div>
              <div className="bg-[#13121f] rounded-xl border border-[#1e1b2e] p-6">
                <h3 className="text-sm font-semibold text-gray-400 mb-4">每日花费趋势</h3>
                <div className="flex items-end gap-2 h-40">
                  {[...usage].reverse().map((u: any) => {
                    const maxCost = Math.max(...usage.map((x: any) => x.cost || 0));
                    const pct = maxCost ? ((u.cost || 0) / maxCost) * 100 : 0;
                    return (
                      <div key={u.id} className="flex-1 flex flex-col items-center gap-1">
                        <div className="text-xs text-gray-500">{(u.cost || 0).toFixed(2)}</div>
                        <div className="w-full bg-indigo-600/60 rounded-t" style={{ height: `${Math.max(pct, 5)}%` }} />
                        <div className="text-xs text-gray-600">{u.date.slice(5)}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="bg-[#13121f] rounded-xl border border-[#1e1b2e] p-6 text-center text-gray-500 text-sm">
              暂无用量数据
            </div>
          )}
        </div>
      )}
    </div>
  );
}
