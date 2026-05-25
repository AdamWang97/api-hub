'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

interface NavApi {
  platform: string;
  slug: string;
}

export function Sidebar() {
  const pathname = usePathname();
  const [apis, setApis] = useState<NavApi[]>([]);

  useEffect(() => {
    fetch('/api/apis')
      .then((r) => r.json())
      .then((data) => setApis(data))
      .catch(() => {});
  }, []);

  const items = [
    { label: '总览', href: '/', icon: '⊞' },
    ...apis.map((a) => ({ label: a.platform, href: `/api-detail/${a.slug}`, icon: '◆' })),
    { label: '设置', href: '/settings', icon: '⚙' },
  ];

  return (
    <nav className="w-56 bg-[#13121f] border-r border-[#1e1b2e] flex flex-col flex-shrink-0 h-screen sticky top-0">
      <div className="p-4 border-b border-[#1e1b2e]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-bold text-sm">A</div>
          <span className="font-semibold text-white">API Hub</span>
        </div>
      </div>
      <div className="flex-1 py-2 overflow-y-auto">
        <div className="px-3 py-1.5 text-xs text-gray-500 uppercase tracking-wider">导航</div>
        {items.map((item) => {
          const isActive = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
                isActive
                  ? 'bg-indigo-500/15 text-indigo-400 border-r-2 border-indigo-400'
                  : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'
              }`}
            >
              <span className="text-base opacity-60">{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </div>
      <div className="p-4 border-t border-[#1e1b2e]">
        <div className="text-xs text-gray-500">CLI 就绪</div>
        <div className="text-xs text-gray-600 mt-1 font-mono">$ api-hub list</div>
      </div>
    </nav>
  );
}
