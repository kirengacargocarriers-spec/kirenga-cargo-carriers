import React, { useState } from 'react';
import { Globe, LogOut, Menu, X } from 'lucide-react';
import type { UserAccount } from '../../types';
import { BrandMark } from './BrandMark';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group?: string;
}

interface DashboardShellProps {
  account: UserAccount;
  workspaceTitle: string;
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  onGoPublic: () => void;
  onLogout: () => void;
  companyName: string;
  logoUrl?: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

export const DashboardShell: React.FC<DashboardShellProps> = ({
  account,
  workspaceTitle,
  navItems,
  activeTab,
  onSelectTab,
  onGoPublic,
  onLogout,
  companyName,
  logoUrl,
  headerAction,
  children,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const currentLabel = navItems.find((n) => n.id === activeTab)?.label || 'Overview';

  const groups = Array.from(new Set(navItems.map((n) => n.group || 'Main')));

  const initials = (account.displayName || account.email || 'K')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B1424] text-slate-300 border-r border-[#D4AF37]/20 lg:m-3 lg:h-[calc(100vh-1.5rem)] lg:rounded-[24px] lg:border lg:shadow-[0_18px_42px_-18px_rgba(8,8,8,0.55)] overflow-hidden">
      <div className="h-18 px-4 py-3 bg-[#080808] border-b border-[#D4AF37]/25 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onGoPublic}
          className="text-left min-w-0 flex-1"
        >
          <BrandMark
            logoUrl={logoUrl}
            companyName={companyName}
            subtitle={workspaceTitle}
            size="sm"
            darkSurface
          />
        </button>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/10"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((group) => (
          <div key={group}>
            {groups.length > 1 && (
              <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#D4AF37]/75">
                {group}
              </p>
            )}
            <ul className="space-y-1">
              {navItems
                .filter((item) => (item.group || 'Main') === group)
                .map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTab(item.id);
                          setSidebarOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs sm:text-[13px] rounded-[16px] transition-all text-left whitespace-nowrap ${
                          active
                            ? 'bg-gradient-to-r from-[#D4AF37] to-[#F4D58A] text-[#080808] font-bold shadow-[0_8px_18px_-8px_rgba(212,175,55,0.65)]'
                            : 'text-slate-300 hover:bg-white/8 hover:text-[#F4D58A] font-medium'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="p-4 bg-[#080808]/75 border-t border-[#D4AF37]/20 space-y-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#650F12] to-[#380808] border border-[#D4AF37]/60 text-[#F4D58A] text-xs font-bold flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">{account.displayName}</p>
            <p className="text-[11px] text-[#A5A5A5] truncate font-mono">{account.email}</p>
            <p className="text-[10px] text-[#D4AF37] mt-0.5 capitalize font-semibold">
              {account.role.replace('_', ' ')}
              {account.department && account.department !== 'none'
                ? ` · ${account.department.replace('_', ' ')}`
                : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onGoPublic}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 border border-white/15 rounded-[14px] hover:border-[#D4AF37]/60 hover:text-[#F4D58A] hover:bg-white/5 transition-colors whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Website</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 border border-white/15 rounded-[14px] hover:bg-[#380808] hover:text-[#F4D58A] hover:border-[#650F12] transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F3F1EC] text-[#080808]">
      <aside className="hidden lg:block w-[280px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[84vw] h-full shadow-2xl rounded-r-[24px] overflow-hidden">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/60 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="mx-4 sm:mx-6 lg:mx-8 mt-3 h-16 bg-white/95 backdrop-blur border border-slate-200/80 rounded-[20px] shadow-[0_10px_28px_-14px_rgba(8,8,8,0.12)] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-3 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-[14px] text-slate-600 hover:text-[#080808] hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">{workspaceTitle}</span>
              <span className="text-[#D4AF37] hidden sm:inline">/</span>
              <h1 className="font-bold text-[#080808] truncate">{currentLabel}</h1>
            </div>
          </div>
          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
