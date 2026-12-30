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

  // Debounce user search input by 250ms and reset to page 1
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
          <Shield className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-white font-medium">Admin Console</span>
        </div>
      }
      topbarRight={
        <Button variant="secondary" size="sm" loading={refreshing} onClick={() => loadAll(true)}>
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </Button>
      }
    >
      <div className="mx-auto max-w-7xl px-4 lg:px-6 py-6 space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-white tracking-tight">Platform Overview</h1>
          <p className="mt-1 text-xs text-slate-400">
            Monitor HookLab infrastructure health, queue depth, and developer account status.
          </p>
        </div>

        {loading && !stats ? (
          <Spinner label="Loading platform metrics…" />
        ) : (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-lg border border-[#1e2736] bg-[#0d1118] p-4">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>Users</span>
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                </div>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-white tabular-nums">
                  {stats?.users?.total ?? 0}
                </p>
                <p className="mt-1 font-mono text-[10px] text-slate-500">
                  {stats?.users?.active ?? 0} active · {stats?.users?.suspended ?? 0} suspended
                </p>
              </div>
              <div className="rounded-lg border border-[#1e2736] bg-[#0d1118] p-4">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>Endpoints</span>
                  <Webhook className="w-3.5 h-3.5 text-slate-500" />
                </div>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-white tabular-nums">
                  {stats?.endpoints?.total ?? 0}
                </p>
              </div>
              <div className="rounded-lg border border-[#1e2736] bg-[#0d1118] p-4">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>Events (24h)</span>
                  <Activity className="w-3.5 h-3.5 text-slate-500" />
                </div>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-300 tabular-nums">
                  {stats?.events?.last24h ?? 0}
                </p>
                <p className="mt-1 font-mono text-[10px] text-slate-500">
                  {stats?.events?.total ?? 0} total captured
                </p>
              </div>
              <div className="rounded-lg border border-[#1e2736] bg-[#0d1118] p-4">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>Deliveries (24h)</span>
                  <Server className="w-3.5 h-3.5 text-slate-500" />
                </div>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-white tabular-nums">
                  {stats?.deliveries?.last24h ?? 0}
                </p>
                <p className="mt-1 font-mono text-[10px] text-rose-300/90">
                  {stats?.deliveries?.failed ?? 0} failed total
                </p>
              </div>
            </div>

            {/* Infrastructure Health */}
            <div className="grid md:grid-cols-3 gap-3">
              <div className="rounded-lg border border-[#1e2736] bg-[#0d1118] p-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Database className="w-4 h-4 text-slate-400" />
                  <div>
                    <p className="text-xs font-medium text-white">MongoDB</p>
                    <p className="font-mono text-[10px] text-slate-500">Primary persistence</p>
                  </div>
                </div>
                <span
                  className={`font-mono text-xs px-2 py-0.5 rounded border ${
                    health?.checks?.mongodb?.status === 'up'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  {health?.checks?.mongodb?.status || 'unknown'}
                </span>
              </div>
              <div className="rounded-lg border border-[#1e2736] bg-[#0d1118] p-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Server className="w-4 h-4 text-slate-400" />
                  <div>
                    <p className="text-xs font-medium text-white">Redis</p>
                    <p className="font-mono text-[10px] text-slate-500">Cache & BullMQ broker</p>
                  </div>
                </div>
                <span
                  className={`font-mono text-xs px-2 py-0.5 rounded border ${
                    health?.checks?.redis?.status === 'up'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  {health?.checks?.redis?.status || 'unknown'}
                </span>
              </div>
              <div className="rounded-lg border border-[#1e2736] bg-[#0d1118] p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-white">API Uptime</p>
                  <p className="font-mono text-[10px] text-slate-500">
                    Queue status: {health?.queues?.status || 'unknown'}
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-slate-200 tabular-nums">
                  {health?.uptimeSeconds != null ? `${health.uptimeSeconds}s` : '—'}
                </span>
              </div>
            </div>

            {/* Users Table */}
            <div className="rounded-xl border border-[#1e2736] bg-[#0d1118] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2736] bg-[#0f141e] px-4 py-3">
                <h2 className="text-sm font-semibold text-white">Users ({pagination.total})</h2>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search name or email…"
                      className="rounded-lg border border-[#2b374d] bg-[#090c12] pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <select
                    value={suspendedFilter}
                    onChange={(e) => {
                      setSuspendedFilter(e.target.value);
                      setPagination((prev) => (prev.page === 1 ? prev : { ...prev, page: 1 }));
                    }}
                    aria-label="Filter users by status"
                    className="rounded-lg border border-[#2b374d] bg-[#090c12] px-2.5 py-1.5 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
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
                    <tr className="border-b border-[#1e2736] bg-[#0a0d14] font-mono text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="px-4 py-2.5 font-medium">User</th>
                      <th className="px-4 py-2.5 font-medium">Role</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium">Last login</th>
                      <th className="px-4 py-2.5 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e2736] text-xs">
                    {users.map((u) => {
                      const isSelf = String(u.id) === String(currentUser?.id);
                      return (
                        <tr key={u.id} className="hover:bg-[#131a26]">
                          <td className="px-4 py-2.5">
                            <p className="font-medium text-white">{u.name}</p>
                            <p className="font-mono text-[11px] text-slate-400">{u.email}</p>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px]">
                            <span
                              className={`px-1.5 py-0.5 rounded border ${
                                u.role === 'admin'
                                  ? 'border-violet-500/30 bg-violet-500/10 text-violet-300'
                                  : 'border-slate-700 bg-slate-800/60 text-slate-300'
                              }`}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px]">
                            <span
                              className={`px-1.5 py-0.5 rounded border ${
                                u.isSuspended
                                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                              }`}
                            >
                              {u.isSuspended ? 'suspended' : 'active'}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-slate-400 tabular-nums">
                            {formatDateTime(u.lastLoginAt)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <Button
                              variant={u.isSuspended ? 'secondary' : 'danger'}
                              size="xs"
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
                <div className="flex items-center justify-between border-t border-[#1e2736] bg-[#0a0d14] px-4 py-2.5 font-mono text-[11px] text-slate-400">
                  <span className="tabular-nums">
                    Page {pagination.page} / {pagination.totalPages} ({pagination.total} total)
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
            ? 'The user will be able to sign in again immediately.'
            : 'All active refresh tokens for this user will be revoked immediately.'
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
            <label htmlFor="suspend-reason" className="block text-xs font-medium text-slate-300 mb-1.5">
              Reason (optional)
            </label>
            <input
              id="suspend-reason"
              type="text"
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="Abuse / rate limit violation"
              className="w-full rounded-lg border border-[#2b374d] bg-[#090c12] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
