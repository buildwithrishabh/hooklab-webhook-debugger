import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  LogOut,
  Menu,
  Shield,
  Webhook,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { HealthPill } from '../ui/HealthPill.jsx';

function HookLabMark() {
  return (
    <div className="flex h-7 w-7 items-center justify-center rounded-md border border-emerald-500/40 bg-emerald-500/12 text-emerald-400 shrink-0">
      <Webhook className="w-4 h-4" />
    </div>
  );
}

export function AppShell({ children, topbarRight, breadcrumbs }) {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const navLinkClass = ({ isActive }) =>
    `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors ${
      isActive
        ? 'bg-[#161e2c] text-white border border-[#2b374d]'
        : 'text-slate-400 hover:bg-[#111722] hover:text-slate-200 border border-transparent'
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex h-13 items-center justify-between border-b border-[#1e2736] px-3.5 shrink-0">
        <Link
          to="/dashboard"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 text-white font-semibold tracking-tight"
        >
          <HookLabMark />
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono text-sm font-semibold">HookLab</span>
            <span className="font-mono text-[10px] text-slate-500">v1</span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-md p-1 text-slate-400 hover:bg-[#161e2c] hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1" aria-label="Main navigation">
        <p className="px-2.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
          Workspace
        </p>
        <NavLink to="/dashboard" end onClick={() => setMobileOpen(false)} className={navLinkClass}>
          <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
          <span>Endpoints</span>
        </NavLink>

        {isAdmin && (
          <>
            <p className="px-2.5 pt-4 pb-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
              Platform
            </p>
            <NavLink to="/admin" onClick={() => setMobileOpen(false)} className={navLinkClass}>
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span>Admin Console</span>
            </NavLink>
          </>
        )}
      </nav>

      {/* Footer: Health & User */}
      <div className="border-t border-[#1e2736] p-2.5 space-y-2.5 shrink-0">
        <HealthPill />
        <div className="flex items-center justify-between gap-2 rounded-lg border border-[#1e2736] bg-[#111722] px-2.5 py-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-200">{user?.name || 'Developer'}</p>
            <p className="truncate font-mono text-[10px] text-slate-500">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-md p-1.5 text-slate-400 hover:bg-[#1e293b] hover:text-rose-300 transition-colors shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#090c12] text-[#e6ecf5]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-58 lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 border-r border-[#1e2736] bg-[#0b0f16] z-30">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] border-r border-[#1e2736] bg-[#0b0f16]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-58">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-13 items-center justify-between gap-3 border-b border-[#1e2736] bg-[#090c12]/90 backdrop-blur-md px-4 lg:px-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-md border border-[#2b374d] bg-[#111722] p-1.5 text-slate-300 hover:text-white"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex items-center gap-2 text-xs font-mono text-slate-400 truncate">
              {breadcrumbs}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">{topbarRight}</div>
        </header>

        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  );
}
