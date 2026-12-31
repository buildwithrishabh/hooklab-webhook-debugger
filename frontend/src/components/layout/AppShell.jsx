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
    `relative flex items-center gap-2.5 rounded px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
      isActive
        ? 'bg-[#16181D] text-[#F2F4F8] before:content-[""] before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:rounded-full before:bg-[#EAB308]'
        : 'text-[#A1A8B3] hover:bg-[#14161B] hover:text-[#F2F4F8]'
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0D0F12]">
      {/* Brand */}
      <div className="flex h-13 items-center justify-between border-b border-[#22252B] px-3.5 shrink-0">
        <Link
          to="/dashboard"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2 text-[#F2F4F8] hover:opacity-90 transition-opacity"
        >
          <Webhook className="w-4 h-4 text-[#EAB308] shrink-0" strokeWidth={2.2} />
          <span className="font-mono text-[13px] font-semibold tracking-tight">hooklab</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden rounded p-1 text-[#A1A8B3] hover:bg-[#16181D] hover:text-[#F2F4F8]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5" aria-label="Main navigation">
        <p className="px-2.5 pb-1.5 text-[10px] font-mono uppercase tracking-wider text-[#7E8694]">
          Workspace
        </p>
        <NavLink to="/dashboard" end onClick={() => setMobileOpen(false)} className={navLinkClass}>
          <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
          <span>Endpoints</span>
        </NavLink>
        <NavLink to="/settings" onClick={() => setMobileOpen(false)} className={navLinkClass}>
          <Settings className="w-3.5 h-3.5 shrink-0" />
          <span>Settings</span>
        </NavLink>

        {isAdmin && (
          <>
            <p className="px-2.5 pt-5 pb-1.5 text-[10px] font-mono uppercase tracking-wider text-[#7E8694]">
              Administration
            </p>
            <NavLink to="/admin" onClick={() => setMobileOpen(false)} className={navLinkClass}>
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span>Admin Console</span>
            </NavLink>
          </>
        )}
      </nav>

      {/* Footer: Shortcuts, Health & Account */}
      <div className="border-t border-[#22252B] p-2.5 space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            setShortcutsOpen(true);
          }}
          className="w-full flex items-center justify-between gap-2 rounded border border-[#22252B] bg-[#0B0C0E] hover:border-[#32363F] hover:text-[#F2F4F8] px-2.5 py-1.5 text-[11px] font-mono text-[#A1A8B3] transition-colors"
        >
          <span className="inline-flex items-center gap-1.5">
            <Keyboard className="w-3.5 h-3.5" />
            Shortcuts
          </span>
          <kbd className="kbd">?</kbd>
        </button>

        <HealthPill />

        <div className="flex items-center justify-between gap-2 rounded border border-[#22252B] bg-[#111317] px-2.5 py-2">
          <div className="min-w-0">
            <p className="truncate text-[12px] font-medium text-[#F2F4F8]">{user?.name || 'Developer'}</p>
            <p className="truncate font-mono text-[10.5px] text-[#7E8694]">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded p-1.5 text-[#A1A8B3] hover:bg-[#1E2128] hover:text-[#FCA5A5] transition-colors shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#0B0C0E] text-[#F2F4F8]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-[#EAB308] focus:px-3 focus:py-1.5 focus:text-xs focus:font-semibold focus:text-[#0B0C0E]"
      >
        Skip to main content
      </a>

      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-56 lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 border-r border-[#22252B] bg-[#0D0F12] z-30">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] border-r border-[#22252B] bg-[#0D0F12]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-56">
        <header className="sticky top-0 z-20 flex h-13 items-center justify-between gap-3 border-b border-[#22252B] bg-[#0B0C0E] px-4 lg:px-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded border border-[#22252B] bg-[#111317] p-1.5 text-[#A1A8B3] hover:text-[#F2F4F8]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex items-center gap-2 text-[12px] font-mono text-[#A1A8B3] truncate">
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
