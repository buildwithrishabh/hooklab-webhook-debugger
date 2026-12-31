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
  { key: 'r', label: 'Refresh event stream' },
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
      breadcrumbs={<span className="text-[#F2F4F8] font-medium">Settings</span>}
    >
      <div className="mx-auto max-w-4xl px-4 lg:px-6 py-6 space-y-8">
        {/* Page Header */}
        <div className="border-b border-[#22252B] pb-5">
          <h1 className="text-xl font-semibold tracking-[-0.025em] text-[#F2F4F8]">
            Account &amp; Workspace Settings
          </h1>
          <p className="mt-1 text-[13px] text-[#A1A8B3]">
            Manage your developer profile, active session security, and workspace diagnostics.
          </p>
        </div>

        {/* Profile */}
        <section className="rounded border border-[#22252B] bg-[#111317] overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[#22252B] bg-[#0D0F12] px-4 py-2.5">
            <User className="w-3.5 h-3.5 text-[#A1A8B3]" />
            <h2 className="font-mono text-[11px] uppercase tracking-wider text-[#A1A8B3]">
              Profile
            </h2>
          </div>
          <dl className="divide-y divide-[#22252B] text-[13px]">
            <div className="grid sm:grid-cols-3 gap-2 px-4 py-3.5">
              <dt className="text-[#7E8694] font-mono text-[12px]">Name</dt>
              <dd className="sm:col-span-2 text-[#F2F4F8] font-medium">{user?.name || '—'}</dd>
            </div>
            <div className="grid sm:grid-cols-3 gap-2 px-4 py-3.5">
              <dt className="text-[#7E8694] font-mono text-[12px]">Email</dt>
              <dd className="sm:col-span-2 flex items-center gap-2 font-mono text-[12.5px] text-[#F2F4F8]">
                <span className="truncate">{user?.email || '—'}</span>
                {user?.email && <CopyButton value={user.email} size="xs" successMessage="Email copied" />}
              </dd>
            </div>
            <div className="grid sm:grid-cols-3 gap-2 px-4 py-3.5">
              <dt className="text-[#7E8694] font-mono text-[12px]">Account ID</dt>
              <dd className="sm:col-span-2 flex items-center gap-2 font-mono text-[12px] text-[#A1A8B3]">
                <span className="truncate">{user?.id || '—'}</span>
                {user?.id && <CopyButton value={user.id} size="xs" successMessage="User ID copied" />}
              </dd>
            </div>
            <div className="grid sm:grid-cols-3 gap-2 px-4 py-3.5">
              <dt className="text-[#7E8694] font-mono text-[12px]">Role</dt>
              <dd className="sm:col-span-2">
                <span
                  className={`inline-flex items-center font-mono text-[11px] px-2 py-0.5 rounded border ${
                    user?.role === 'admin'
                      ? 'border-yellow-500/35 bg-yellow-500/10 text-yellow-300'
                      : 'border-[#2C3038] bg-[#16181D] text-[#A1A8B3]'
                  }`}
                >
                  {user?.role || 'user'}
                </span>
              </dd>
            </div>
          </dl>
        </section>

        {/* Session & Security */}
        <section className="rounded border border-[#22252B] bg-[#111317] overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[#22252B] bg-[#0D0F12] px-4 py-2.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#A1A8B3]" />
            <h2 className="font-mono text-[11px] uppercase tracking-wider text-[#A1A8B3]">
              Session &amp; Security
            </h2>
          </div>
          <div className="divide-y divide-[#22252B]">
            <div className="px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[13px] font-medium text-[#F2F4F8]">How you stay signed in</p>
                <p className="text-[12px] text-[#A1A8B3]">
                  Your access token stays only in memory. Your session renews safely using an HttpOnly cookie that JavaScript cannot read.
                </p>
              </div>
              <span className="font-mono text-[11px] text-[#EAB308] shrink-0">Active</span>
            </div>
            <div className="px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[13px] font-medium text-[#F2F4F8]">Sign out of current session</p>
                <p className="text-[12px] text-[#A1A8B3]">
                  Revokes the current refresh token server-side and clears the session cookie.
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
        <section className="rounded border border-[#22252B] bg-[#111317] overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[#22252B] bg-[#0D0F12] px-4 py-2.5">
            <Keyboard className="w-3.5 h-3.5 text-[#A1A8B3]" />
            <h2 className="font-mono text-[11px] uppercase tracking-wider text-[#A1A8B3]">
              Keyboard Shortcuts
            </h2>
          </div>
          <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 divide-[#22252B]">
            {SHORTCUTS.map((s) => (
              <div
                key={s.key}
                className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#22252B] text-[12.5px]"
              >
                <span className="text-[#A1A8B3]">{s.label}</span>
                <kbd className="kbd">{s.key}</kbd>
              </div>
            ))}
          </div>
        </section>

        {/* System Status */}
        <section className="space-y-2">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-[#7E8694]">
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
