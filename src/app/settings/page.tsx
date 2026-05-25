'use client';

import { useEffect, useState } from 'react';

interface Project { id: string; name: string; path: string; apiCount?: number; }

export default function SettingsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/full-apis').then(r => r.json()).then(data => {
      const projs = (data.projects || []).map((p: any) => ({
        ...p,
        apiCount: (data.apis || []).filter((a: any) => a.project_id === p.id).length,
      }));
      setProjects(projs);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-white mb-1">设置</h1>
      <p className="text-gray-500 text-sm mb-8">管理项目和数据库</p>

      <h3 className="text-sm font-semibold text-gray-400 mb-3">已注册项目</h3>
      <div className="space-y-3 mb-6">
        {projects.map(p => (
          <div key={p.id} className="bg-[#13121f] rounded-xl border border-[#1e1b2e] px-4 py-3 flex items-center justify-between">
            <div>
              <div className="text-sm text-white">{p.name}</div>
              <div className="text-xs text-gray-500 font-mono">{p.path}</div>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-xs text-gray-500">{p.apiCount || 0} 个 API</span>
              <button className="text-xs text-indigo-400 hover:text-indigo-300">扫描</button>
              <button className="text-xs text-red-400 hover:text-red-300">删除</button>
            </div>
          </div>
        ))}
        {projects.length === 0 && !loading && (
          <div className="text-gray-500 text-sm">暂无项目</div>
        )}
      </div>

      <button className="bg-[#1e1b2e] hover:bg-[#2d2b3d] text-gray-300 text-sm px-4 py-2 rounded-lg border border-[#2d2b3d] mb-8">
        + 添加项目
      </button>

      <h3 className="text-sm font-semibold text-gray-400 mb-3">CLI 使用</h3>
      <div className="bg-[#13121f] rounded-xl border border-[#1e1b2e] p-4 font-mono text-xs space-y-1">
        <div className="text-gray-500"># 列出所有 API</div>
        <div className="text-green-400">$ api-hub list</div>
        <div className="text-gray-500 mt-2"># 扫描项目</div>
        <div className="text-green-400">$ api-hub scan /path/to/project</div>
        <div className="text-gray-500 mt-2"># 查看用量（JSON，适合 LLM 调用）</div>
        <div className="text-green-400">$ api-hub usage --json</div>
      </div>
    </div>
  );
}
