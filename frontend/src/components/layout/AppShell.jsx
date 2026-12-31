import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Keyboard,
  LayoutGrid,
  LogOut,
  Menu,
  Settings,
  Shield,
  Webhook,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { HealthPill } from '../ui/HealthPill.jsx';
import { KeyboardShortcutsModal } from '../ui/KeyboardShortcutsModal.jsx';

export function AppShell({ children, topbarRight, breadcrumbs }) {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(e) {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const navLinkClass = ({ isActive }) =>
    `relative flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
      isActive
        ? 'bg-[#1c1c20] text-[#f4f4f5] before:content-[""] before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:rounded-full before:bg-[#eab308]'
        : 'text-[#a1a1aa] hover:bg-[#141417] hover:text-[#f4f4f5]'
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0f0f11]">
      {/* Brand */}
      <div className="flex h-14 items-center justify-between border-b border-white/[0.08] px-4 shrink-0">
        <Link
          to="/dashboard"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2 text-[#f4f4f5] hover:opacity-90 transition-opacity"
        >
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#eab308]/15 border border-[#eab308]/30">
            <Webhook className="w-3.5 h-3.5 text-[#eab308]" strokeWidth={2.2} />
          </span>
          <span className="font-mono text-[13.5px] font-semibold tracking-tight">hooklab</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-md p-1 text-zinc-400 hover:bg-[#1c1c20] hover:text-zinc-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
        <p className="px-2.5 pb-1.5 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
          Workspace
        </p>
        <NavLink to="/dashboard" end onClick={() => setMobileOpen(false)} className={navLinkClass}>
          <LayoutGrid className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>Endpoints</span>
        </NavLink>
        <NavLink to="/settings" onClick={() => setMobileOpen(false)} className={navLinkClass}>
          <Settings className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>Settings</span>
        </NavLink>

        {isAdmin && (
          <>
            <p className="px-2.5 pt-5 pb-1.5 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              Administration
            </p>
            <NavLink to="/admin" onClick={() => setMobileOpen(false)} className={navLinkClass}>
              <Shield className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>Admin Console</span>
            </NavLink>
          </>
        )}
      </nav>

      {/* Footer: Shortcuts, Health & Account */}
      <div className="border-t border-white/[0.08] p-3 space-y-2.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            setShortcutsOpen(true);
          }}
          className="w-full flex items-center justify-between gap-2 rounded-md border border-white/[0.08] bg-[#09090b] hover:border-white/[0.16] hover:text-zinc-100 px-2.5 py-1.5 text-[11px] font-mono text-zinc-400 transition-colors"
        >
          <span className="inline-flex items-center gap-1.5">
            <Keyboard className="w-3.5 h-3.5" />
            Shortcuts
          </span>
          <kbd className="kbd">?</kbd>
        </button>

        <HealthPill />

        <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#141417] px-2.5 py-2">
          <div className="min-w-0">
            <p className="truncate text-[12px] font-medium text-zinc-100">{user?.name || 'Developer'}</p>
            <p className="truncate font-mono text-[10.5px] text-zinc-400">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-md p-1.5 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-300 transition-colors shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#09090b] text-[#f4f4f5]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-[#eab308] focus:px-3 focus:py-1.5 focus:text-xs focus:font-semibold focus:text-[#09090b]"
      >
        Skip to main content
      </a>

      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 border-r border-white/[0.08] bg-[#0f0f11] z-30">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] border-r border-white/[0.08] bg-[#0f0f11] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#09090b]/85 backdrop-blur-md px-4 lg:px-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-md border border-white/[0.1] bg-[#141417] p-1.5 text-zinc-300 hover:text-white"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex items-center gap-2 text-[12px] font-mono text-zinc-400 truncate">
              {breadcrumbs}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">{topbarRight}</div>
        </header>

        <main id="main-content" className="flex-1 min-w-0">
          {children}
        </main>
      </div>

      <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
