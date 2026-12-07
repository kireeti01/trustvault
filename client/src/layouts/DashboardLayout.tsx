import React, { useState } from 'react';
import {
  FileText,
  History,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Settings,
  Share2,
  ShieldAlert,
  X,
} from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';

export const DashboardLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/documents', label: 'My Documents', icon: FileText },
    { to: '/shared', label: 'Shared With Me', icon: Share2 },
    { to: '/audit', label: 'Audit Logs', icon: History },
    ...(user?.role === 'ADMIN'
      ? [{ to: '/admin', label: 'Admin Security', icon: ShieldAlert }]
      : []),
    { to: '/settings', label: 'Profile & Settings', icon: Settings },
  ];

  const initials = (user?.fullName || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const renderNavLinks = () => (
    <nav className="mt-6 flex-1 space-y-1.5 px-3">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-900/30'
                  : 'text-slate-300 hover:bg-navy-800/80 hover:text-white'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-navy-800 bg-navy-900 text-white lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="flex h-16 items-center border-b border-navy-800/90 px-5">
          <Logo dark size="md" />
        </div>

        {renderNavLinks()}

        <div className="border-t border-navy-800/90 p-4">
          <div className="rounded-xl border border-navy-700/60 bg-navy-850/90 p-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600/20 text-xs font-bold text-blue-300">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="truncate text-sm font-semibold text-white">{user?.fullName}</p>
                  <span className="shrink-0 rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-300">
                    {user?.role}
                  </span>
                </div>
                <p className="truncate text-xs text-slate-400">{user?.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-navy-700 bg-navy-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-navy-700 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-navy-950/65 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 flex w-64 flex-col bg-navy-900 text-white shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-navy-800 px-5">
              <Logo dark size="sm" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-navy-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks()}
            <div className="border-t border-navy-800 p-4">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-navy-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-navy-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:hidden">
          <Logo size="sm" />
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-xl border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        {/* Desktop Subtle Security Status Bar */}
        <div className="hidden h-12 items-center justify-between border-b border-slate-200/80 bg-white px-8 lg:flex">
          <span className="text-xs font-medium text-slate-500">
            Confidential Document Governance Workspace
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
            <Lock className="h-3 w-3" />
            Server Session Verified
          </span>
        </div>

        <main className="animate-fade-in mx-auto w-full max-w-7xl flex-1 p-5 sm:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
