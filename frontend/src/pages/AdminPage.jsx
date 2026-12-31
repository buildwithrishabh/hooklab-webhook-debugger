import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Database,
  RefreshCw,
  Search,
  Server,
  Shield,
  Users,
  Webhook,
} from 'lucide-react';
import { api, isRequestAborted } from '../lib/api.js';
import { formatDateTime } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { AppShell } from '../components/layout/AppShell.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { Modal } from '../components/ui/Modal.jsx';

function formatUptime(totalSeconds) {
  if (totalSeconds == null || !Number.isFinite(totalSeconds)) return '—';
  const secs = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(secs / 86400);
  const hours = Math.floor((secs % 86400) / 3600);
  const mins = Math.floor((secs % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m ${secs % 60}s`;
}

export function AdminPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [stats, setStats] = useState(null);
  const [health, setHealth] = useState(null);
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const abortRef = useRef(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [suspendedFilter, setSuspendedFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [suspendTarget, setSuspendTarget] = useState(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [updatingUser, setUpdatingUser] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPagination((prev) => (prev.page === 1 ? prev : { ...prev, page: 1 }));
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const loadAll = useCallback(
    async (quiet = false) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (quiet) setRefreshing(true);
      else setLoading(true);
      try {
        const [statsRes, healthRes, usersRes] = await Promise.all([
          api.adminStats({ signal: controller.signal }),
          api.adminHealth({ signal: controller.signal }).catch((err) => {
            if (isRequestAborted(err)) throw err;
            return { data: { status: 'degraded', error: err.message } };
          }),
          api.adminUsers(
            {
              page: pagination.page,
              limit: 20,
              search: debouncedSearch || undefined,
              isSuspended: suspendedFilter === '' ? undefined : suspendedFilter,
            },
            { signal: controller.signal }
          ),
        ]);
        if (controller.signal.aborted) return;
        setStats(statsRes.data);
        setHealth(healthRes.data);
        setUsers(usersRes.data?.users || []);
        if (usersRes.data?.pagination) setPagination(usersRes.data.pagination);
      } catch (err) {
        if (isRequestAborted(err)) return;
        toast.error(err.message || 'Failed to load admin console');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [pagination.page, debouncedSearch, suspendedFilter, toast]
  );

  useEffect(() => {
    loadAll();
    return () => abortRef.current?.abort();
  }, [loadAll]);

  async function handleConfirmSuspend() {
    if (!suspendTarget) return;
    const nextSuspended = !suspendTarget.isSuspended;
    setUpdatingUser(true);
    try {
      const res = await api.adminSuspendUser(suspendTarget.id, {
        isSuspended: nextSuspended,
        reason: nextSuspended ? suspendReason.trim() || undefined : undefined,
      });
      const updated = res.data?.user;
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      toast.success(
        `${updated.email} ${updated.isSuspended ? 'suspended (sessions revoked)' : 'reactivated'}`
      );
      setSuspendTarget(null);
      setSuspendReason('');
      loadAll(true);
    } catch (err) {
      toast.error(err.message || 'Failed to update user status');
    } finally {
      setUpdatingUser(false);
    }
  }

  return (
    <AppShell
      breadcrumbs={
        <div className="flex items-center gap-2">
          <span className="text-zinc-500">Administration</span>
          <span className="text-zinc-600">/</span>
          <Shield className="w-3.5 h-3.5 text-indigo-400" />
          <span className="text-zinc-100 font-medium">Admin Console</span>
        </div>
      }
      topbarRight={
        <Button variant="secondary" size="sm" loading={refreshing} onClick={() => loadAll(true)}>
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </Button>
      }
    >
      <div className="mx-auto max-w-7xl px-4 lg:px-8 py-6 space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100 tracking-[-0.025em]">
            Platform Overview
          </h1>
          <p className="mt-1 text-[13px] text-zinc-400">
            Check service health, platform activity, and manage user accounts.
          </p>
        </div>

        {loading && !stats ? (
          <Spinner label="Loading platform metrics…" />
        ) : (
          <>
            {/* Balanced KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-white/[0.08] bg-[#141417] px-4 py-4">
                <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
                  <span>Users</span>
                  <Users className="w-3.5 h-3.5 text-zinc-500" />
                </div>
                <p className="mt-2 font-mono text-2xl font-semibold text-zinc-100 tabular-nums">
                  {(stats?.users?.total ?? 0).toLocaleString()}
                </p>
                <p className="mt-1 font-mono text-[11px] text-zinc-500 tabular-nums">
                  <span className="text-emerald-400">{(stats?.users?.active ?? 0).toLocaleString()} active</span>
                  {' · '}
                  <span className={(stats?.users?.suspended ?? 0) > 0 ? 'text-rose-400' : ''}>
                    {(stats?.users?.suspended ?? 0).toLocaleString()} suspended
                  </span>
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#141417] px-4 py-4">
                <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
                  <span>Endpoints</span>
                  <Webhook className="w-3.5 h-3.5 text-zinc-500" />
                </div>
                <p className="mt-2 font-mono text-2xl font-semibold text-zinc-100 tabular-nums">
                  {(stats?.endpoints?.total ?? 0).toLocaleString()}
                </p>
                <p className="mt-1 font-mono text-[11px] text-zinc-500">
                  Active receivers
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#141417] px-4 py-4">
                <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
                  <span>Events (24h)</span>
                  <Activity className="w-3.5 h-3.5 text-zinc-500" />
                </div>
                <p className="mt-2 font-mono text-2xl font-semibold text-zinc-100 tabular-nums">
                  {(stats?.events?.last24h ?? 0).toLocaleString()}
                </p>
                <p className="mt-1 font-mono text-[11px] text-zinc-500 tabular-nums">
                  {(stats?.events?.total ?? 0).toLocaleString()} total captured
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#141417] px-4 py-4">
                <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
                  <span>Deliveries (24h)</span>
                  <Server className="w-3.5 h-3.5 text-zinc-500" />
                </div>
                <p className="mt-2 font-mono text-2xl font-semibold text-zinc-100 tabular-nums">
                  {(stats?.deliveries?.last24h ?? 0).toLocaleString()}
                </p>
                <p
                  className={`mt-1 font-mono text-[11px] tabular-nums ${
                    (stats?.deliveries?.failed ?? 0) > 0 ? 'text-rose-400' : 'text-zinc-500'
                  }`}
                >
                  {(stats?.deliveries?.failed ?? 0).toLocaleString()} failed total
                </p>
              </div>
            </div>

            {/* Infrastructure Health Strip */}
            <div className="grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.08] rounded-xl border border-white/[0.08] bg-[#0f0f11]">
              <div className="px-4 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Database className="w-4 h-4 text-zinc-400" />
                  <div>
                    <p className="text-[12.5px] font-medium text-zinc-100">MongoDB</p>
                    <p className="font-mono text-[10.5px] text-zinc-500">Database</p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 font-mono text-[11px] px-2.5 py-0.5 rounded-full border ${
                    health?.checks?.mongodb?.status === 'up'
                      ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                      : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      health?.checks?.mongodb?.status === 'up' ? 'bg-emerald-400' : 'bg-rose-400'
                    }`}
                  />
                  {health?.checks?.mongodb?.status || 'unknown'}
                </span>
              </div>

              <div className="px-4 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Server className="w-4 h-4 text-zinc-400" />
                  <div>
                    <p className="text-[12.5px] font-medium text-zinc-100">Redis</p>
                    <p className="font-mono text-[10.5px] text-zinc-500">Queue &amp; cache</p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 font-mono text-[11px] px-2.5 py-0.5 rounded-full border ${
                    health?.checks?.redis?.status === 'up'
                      ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                      : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      health?.checks?.redis?.status === 'up' ? 'bg-emerald-400' : 'bg-rose-400'
                    }`}
                  />
                  {health?.checks?.redis?.status || 'unknown'}
                </span>
              </div>

              <div className="px-4 py-3.5 flex items-center justify-between">
                <div>
                  <p className="text-[12.5px] font-medium text-zinc-100">API Uptime</p>
                  <p className="font-mono text-[10.5px] text-zinc-500">
                    Queue status:{' '}
                    <span className={health?.queues?.status === 'up' ? 'text-emerald-400' : 'text-amber-400'}>
                      {health?.queues?.status || 'unknown'}
                    </span>
                  </p>
                </div>
                <span
                  title={health?.uptimeSeconds != null ? `${health.uptimeSeconds.toLocaleString()} seconds` : undefined}
                  className="font-mono text-sm font-semibold text-zinc-100 tabular-nums"
                >
                  {formatUptime(health?.uptimeSeconds)}
                </span>
              </div>
            </div>

            {/* Users Table */}
            <div className="rounded-xl border border-white/[0.08] bg-[#141417] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0f0f11] px-4 py-3">
                <h2 className="text-sm font-semibold text-zinc-100 tabular-nums">
                  Users ({pagination.total.toLocaleString()})
                </h2>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search name or email…"
                      className="rounded-md border border-white/[0.1] bg-[#09090b] pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#eab308] focus:outline-none"
                    />
                  </div>
                  <select
                    value={suspendedFilter}
                    onChange={(e) => {
                      setSuspendedFilter(e.target.value);
                      setPagination((prev) => (prev.page === 1 ? prev : { ...prev, page: 1 }));
                    }}
                    aria-label="Filter users by status"
                    className="ui-select"
                  >
                    <option value="">All users</option>
                    <option value="false">Active only</option>
                    <option value="true">Suspended only</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-white/[0.08] bg-[#0f0f11]/60 font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                      <th className="px-4 py-2.5 font-medium">User</th>
                      <th className="px-4 py-2.5 font-medium">Role</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium">Last login</th>
                      <th className="px-4 py-2.5 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-xs">
                    {users.map((u) => {
                      const isSelf = String(u.id) === String(currentUser?.id);
                      return (
                        <tr key={u.id} className="hover:bg-[#1c1c20]/60 transition-colors">
                          <td className="px-4 py-3">
                            <p className="font-medium text-zinc-100">{u.name}</p>
                            <p className="font-mono text-[11px] text-zinc-400">{u.email}</p>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px]">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full border ${
                                u.role === 'admin'
                                  ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300'
                                  : 'border-zinc-500/25 bg-zinc-500/10 text-zinc-300'
                              }`}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px]">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border ${
                                u.isSuspended
                                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                                  : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  u.isSuspended ? 'bg-rose-400' : 'bg-emerald-400'
                                }`}
                              />
                              {u.isSuspended ? 'suspended' : 'active'}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-zinc-400 tabular-nums">
                            {formatDateTime(u.lastLoginAt)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button
                              variant={isSelf ? 'ghost' : u.isSuspended ? 'secondary' : 'danger'}
                              size="xs"
                              className="min-w-[82px]"
                              disabled={isSelf}
                              onClick={() => {
                                setSuspendTarget(u);
                                setSuspendReason('');
                              }}
                            >
                              {isSelf ? 'You' : u.isSuspended ? 'Reactivate' : 'Suspend'}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {pagination.totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-white/[0.08] bg-[#0f0f11] px-4 py-2.5 font-mono text-[11px] text-zinc-400">
                  <span className="tabular-nums">
                    Page {pagination.page} / {pagination.totalPages} ({pagination.total.toLocaleString()} total)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="xs"
                      disabled={pagination.page <= 1}
                      onClick={() =>
                        setPagination((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))
                      }
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      size="xs"
                      disabled={pagination.page >= pagination.totalPages}
                      onClick={() =>
                        setPagination((prev) => ({
                          ...prev,
                          page: Math.min(prev.totalPages, prev.page + 1),
                        }))
                      }
                    >
                      Next
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <Modal
        open={Boolean(suspendTarget)}
        onClose={() => setSuspendTarget(null)}
        title={
          suspendTarget?.isSuspended
            ? `Reactivate ${suspendTarget?.email}?`
            : `Suspend ${suspendTarget?.email}?`
        }
        description={
          suspendTarget?.isSuspended
            ? 'This user will be able to sign in again right away.'
            : 'This signs the user out everywhere by revoking their active sessions.'
        }
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSuspendTarget(null)} disabled={updatingUser}>
              Cancel
            </Button>
            <Button
              variant={suspendTarget?.isSuspended ? 'primary' : 'dangerSolid'}
              loading={updatingUser}
              onClick={handleConfirmSuspend}
            >
              {suspendTarget?.isSuspended ? 'Reactivate user' : 'Suspend user'}
            </Button>
          </>
        }
      >
        {!suspendTarget?.isSuspended && (
          <div>
            <label htmlFor="suspend-reason" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Reason (optional)
            </label>
            <input
              id="suspend-reason"
              type="text"
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="Abuse / rate limit violation"
              className="w-full rounded-md border border-white/[0.1] bg-[#09090b] px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#eab308] focus:outline-none"
            />
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
