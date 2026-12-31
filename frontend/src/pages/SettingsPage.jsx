import { useNavigate } from 'react-router-dom';
import { Keyboard, LogOut, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { AppShell } from '../components/layout/AppShell.jsx';
import { Button } from '../components/ui/Button.jsx';
import { CopyButton } from '../components/ui/CopyButton.jsx';
import { HealthPill } from '../components/ui/HealthPill.jsx';

const SHORTCUTS = [
  { key: '/', label: 'Focus event search input' },
  { key: 'j', label: 'Select next captured event' },
  { key: 'k', label: 'Select previous captured event' },
  { key: 'R', label: 'Replay selected event' },
  { key: '?', label: 'Open keyboard shortcuts dialog' },
  { key: 'Esc', label: 'Close active modal or dialog' },
];

export function SettingsPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <AppShell
      breadcrumbs={
        <div className="flex items-center gap-2">
          <span className="text-zinc-500">Workspace</span>
          <span className="text-zinc-600">/</span>
          <span className="text-zinc-100 font-medium">Settings</span>
        </div>
      }
    >
      <div className="mx-auto max-w-4xl px-4 lg:px-8 py-6 space-y-6">
        {/* Page Header */}
        <div className="border-b border-white/[0.08] pb-5">
          <h1 className="text-xl font-semibold tracking-[-0.025em] text-zinc-100">
            Account &amp; Workspace Settings
          </h1>
          <p className="mt-1 text-[13px] text-zinc-400">
            Manage your developer profile, active session security, and workspace diagnostics.
          </p>
        </div>

        {/* Profile */}
        <section className="rounded-xl border border-white/[0.08] bg-[#141417] overflow-hidden">
          <div className="flex items-center gap-2 border-b border-white/[0.08] bg-[#0f0f11] px-4 py-2.5">
            <User className="w-3.5 h-3.5 text-zinc-400" />
            <h2 className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              Profile
            </h2>
          </div>
          <dl className="divide-y divide-white/[0.06] text-[13px]">
            <div className="grid sm:grid-cols-3 gap-2 px-4 py-3.5 items-center">
              <dt className="text-zinc-400 font-mono text-[12px]">Name</dt>
              <dd className="sm:col-span-2 text-zinc-100 font-medium">{user?.name || '—'}</dd>
            </div>
            <div className="grid sm:grid-cols-3 gap-2 px-4 py-3.5 items-center">
              <dt className="text-zinc-400 font-mono text-[12px]">Email</dt>
              <dd className="sm:col-span-2 flex items-center gap-2 font-mono text-[12.5px] text-zinc-100">
                <span className="truncate">{user?.email || '—'}</span>
                {user?.email && <CopyButton value={user.email} size="xs" successMessage="Email copied" />}
              </dd>
            </div>
            <div className="grid sm:grid-cols-3 gap-2 px-4 py-3.5 items-center">
              <dt className="text-zinc-400 font-mono text-[12px]">Account ID</dt>
              <dd className="sm:col-span-2 flex items-center gap-2 font-mono text-[12px] text-zinc-300 tabular-nums">
                <span className="truncate">{user?.id || '—'}</span>
                {user?.id && <CopyButton value={user.id} size="xs" successMessage="User ID copied" />}
              </dd>
            </div>
            <div className="grid sm:grid-cols-3 gap-2 px-4 py-3.5 items-center">
              <dt className="text-zinc-400 font-mono text-[12px]">Role</dt>
              <dd className="sm:col-span-2">
                <span
                  className={`inline-flex items-center font-mono text-[11px] px-2 py-0.5 rounded-full border ${
                    user?.role === 'admin'
                      ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300'
                      : 'border-zinc-500/25 bg-zinc-500/10 text-zinc-300'
                  }`}
                >
                  {user?.role || 'user'}
                </span>
              </dd>
            </div>
          </dl>
        </section>

        {/* Session & Security */}
        <section className="rounded-xl border border-white/[0.08] bg-[#141417] overflow-hidden">
          <div className="flex items-center gap-2 border-b border-white/[0.08] bg-[#0f0f11] px-4 py-2.5">
            <ShieldCheck className="w-3.5 h-3.5 text-zinc-400" />
            <h2 className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              Session &amp; Security
            </h2>
          </div>
          <div className="divide-y divide-white/[0.06]">
            <div className="px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[13px] font-medium text-zinc-100">How you stay signed in</p>
                <p className="text-[12.5px] leading-relaxed text-zinc-400">
                  Access tokens stay strictly in memory. Your session renews safely using an HttpOnly cookie unreadable by JavaScript.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] text-emerald-300 shrink-0 self-start sm:self-center">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                Active
              </span>
            </div>
            <div className="px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[13px] font-medium text-zinc-100">Sign out of current session</p>
                <p className="text-[12.5px] text-zinc-400">
                  Revokes your current refresh token server-side and clears the session cookie.
                </p>
              </div>
              <Button variant="danger" size="sm" onClick={handleLogout}>
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </Button>
            </div>
          </div>
        </section>

        {/* Keyboard Shortcuts */}
        <section className="rounded-xl border border-white/[0.08] bg-[#141417] overflow-hidden">
          <div className="flex items-center gap-2 border-b border-white/[0.08] bg-[#0f0f11] px-4 py-2.5">
            <Keyboard className="w-3.5 h-3.5 text-zinc-400" />
            <h2 className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              Keyboard Shortcuts
            </h2>
          </div>
          <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 divide-white/[0.06]">
            {SHORTCUTS.map((s) => (
              <div
                key={s.key}
                className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.06] sm:odd:border-r text-[12.5px]"
              >
                <span className="text-zinc-300">{s.label}</span>
                <kbd className="kbd">{s.key}</kbd>
              </div>
            ))}
          </div>
        </section>

        {/* System Status */}
        <section className="space-y-2.5">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
            System Status
          </h2>
          <div className="max-w-sm">
            <HealthPill />
          </div>
        </section>
      </div>
    </AppShell>
  );
}
