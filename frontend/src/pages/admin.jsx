import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Database,
  RefreshCw,
  RotateCcw,
  Server,
  Users,
  Webhook,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../state/auth.jsx';
import { useToast } from '../state/toast.jsx';
import {
  Badge,
  Button,
  ConfirmModal,
  Empty,
  ErrorBlock,
  Field,
  PageHeader,
  Pagination,
  Panel,
  PanelFooter,
  PanelHeader,
  SearchInput,
  SkeletonList,
  StatCard,
  formatUptime,
  statusTone,
  time,
} from '../components/ui.jsx';
import { Shell } from '../components/shell.jsx';

export function Admin() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [stats, setStats] = useState(null);
  const [health, setHealth] = useState(null);
  const [users, setUsers] = useState([]);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const searchWrapRef = useRef(null);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
      event.preventDefault();
      searchWrapRef.current?.querySelector('input')?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const load = useCallback(
    async (quiet = false) => {
      if (quiet) setRefreshing(true);
      else setLoading(true);
      setLoadError('');
      try {
        const [s, h, u] = await Promise.all([
          api.adminStats(),
          api.adminHealth().catch((e) => ({ data: { status: 'degraded', error: e.message } })),
          api.adminUsers({
            page,
            limit: 20,
            search: search || undefined,
            isSuspended: status || undefined,
          }),
        ]);
        setStats(s.data);
        setHealth(h.data);
        setUsers(u.data.users || []);
        setPagination(u.data.pagination || { page, totalPages: 1, total: 0 });
      } catch (e) {
        setLoadError(e.message);
        toast.error(e.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, search, status, toast]
  );

  useEffect(() => {
    load();
  }, [load]);

  async function submitSuspend() {
    if (!target) return;
    setSaving(true);
    try {
      const next = !target.isSuspended;
      const r = await api.suspendUser(target.id, {
        isSuspended: next,
        reason: next ? reason.trim() || undefined : undefined,
      });
      toast.success(`${r.data.user.email} ${next ? 'suspended' : 'reactivated'}.`);
      setTarget(null);
      setReason('');
      load(true);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  const queueHealth = health?.queues?.status || 'unknown';
  const hasFilters = Boolean(query.trim() || status);

  return (
    <Shell
      title="Admin"
      actions={
        <Button
          className="dash-refresh-btn"
          aria-label="Refresh admin dashboard"
          onClick={() => load(true)}
          disabled={refreshing || loading}
        >
          <RefreshCw size={14} className={refreshing || loading ? 'icon-spin' : ''} aria-hidden="true" />
          <span className="dash-refresh-text">Refresh</span>
        </Button>
      }
    >
      <div className="page-wrap admin-page">
        <PageHeader
          title="Admin"
          description="Platform usage, service health, and account access."
        />

        {loadError && (
          <div className="tab-error-banner">
            <ErrorBlock error={loadError} />
            <Button size="small" onClick={() => load(Boolean(stats))}>
              Retry
            </Button>
          </div>
        )}

        {loading && !stats ? (
          <SkeletonList rows={4} />
        ) : (
          <>
            <div className="stat-grid cols-4">
              <StatCard
                label="Users"
                value={stats?.users?.total || 0}
                detail={`${stats?.users?.active || 0} active · ${stats?.users?.suspended || 0} suspended`}
                icon={Users}
              />
              <StatCard
                label="Endpoints"
                value={stats?.endpoints?.total || 0}
                detail="Total configured receivers"
                icon={Webhook}
              />
              <StatCard
                label="Events (24h)"
                value={stats?.events?.last24h || 0}
                detail={`${(stats?.events?.total || 0).toLocaleString()} overall captured`}
                icon={Activity}
              />
              <StatCard
                label="Deliveries (24h)"
                value={stats?.deliveries?.last24h || 0}
                detail={`${stats?.deliveries?.failed || 0} failed overall`}
                icon={RotateCcw}
              />
            </div>

            <Panel className="infra-panel">
              <PanelHeader
                title="Service health"
                description="Live database, cache, and queue readiness"
                statusDot={health?.status === 'ready' ? 'ready' : 'degraded'}
                right={<span className="infra-uptime">Uptime {formatUptime(health?.uptimeSeconds)}</span>}
              />

              <div className="infra-grid">
                <Infra
                  icon={Database}
                  name="MongoDB"
                  value={health?.checks?.mongodb?.status || 'unknown'}
                  detail="Database"
                />
                <Infra
                  icon={Server}
                  name="Redis"
                  value={health?.checks?.redis?.status || 'unknown'}
                  detail="Cache"
                />
                <Infra
                  icon={Activity}
                  name="Delivery queue"
                  value={queueHealth}
                  detail="Background jobs"
                />
              </div>
            </Panel>

            <Panel className="users-panel overflow-visible">
              <PanelHeader
                title="Accounts"
                description="Manage platform user access and account status"
                right={
                  <div className="user-filters">
                    <div className="filter-pills" role="group" aria-label="Filter account status">
                      {[
                        ['', 'All', stats?.users?.total ?? pagination.total],
                        ['false', 'Active', stats?.users?.active],
                        ['true', 'Suspended', stats?.users?.suspended],
                      ].map(([value, label, count]) => (
                        <button
                          type="button"
                          key={label}
                          aria-pressed={status === value}
                          className={status === value ? 'active' : ''}
                          onClick={() => {
                            setStatus(value);
                            setPage(1);
                          }}
                        >
                          {label}
                          {count != null && <span className="pill-count">{count}</span>}
                        </button>
                      ))}
                    </div>
                    <div ref={searchWrapRef} className="dash-search-wrap">
                      <SearchInput
                        value={query}
                        onChange={setQuery}
                        placeholder="Search name or email (/)"
                        label="Search user accounts"
                      />
                    </div>
                  </div>
                }
              />

              {users.length === 0 ? (
                <div className="panel-pad panel-pad-empty">
                  <Empty
                    icon={Users}
                    title="No matching accounts"
                    text="Try adjusting your search query or account status filter."
                    action={
                      hasFilters ? (
                        <Button
                          size="small"
                          onClick={() => {
                            setQuery('');
                            setStatus('');
                            setPage(1);
                          }}
                        >
                          Clear filters
                        </Button>
                      ) : null
                    }
                  />
                </div>
              ) : (
                <div className="table-scroll">
                  <table className="data-table users-table">
                    <thead>
                      <tr>
                        <th>Account</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Last sign in</th>
                        <th className="align-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((person) => {
                        const isSelf = String(person.id) === String(currentUser?.id);
                        return (
                          <tr key={person.id}>
                            <td>
                              <b>{person.name}</b>
                              <small>{person.email}</small>
                            </td>
                            <td>
                              <Badge tone={person.role === 'admin' ? 'info' : 'neutral'}>
                                {formatStatusLabel(person.role)}
                              </Badge>
                            </td>
                            <td>
                              <Badge tone={person.isSuspended ? 'bad' : 'good'}>
                                {person.isSuspended ? 'Suspended' : 'Active'}
                              </Badge>
                            </td>
                            <td className="users-time-cell">{time(person.lastLoginAt)}</td>
                            <td className="align-right">
                              {isSelf ? (
                                <Badge>You</Badge>
                              ) : (
                                <Button
                                  size="small"
                                  kind="secondary"
                                  className={`users-action-btn ${person.isSuspended ? '' : 'suspend-quiet'}`.trim()}
                                  onClick={() => {
                                    setTarget(person);
                                    setReason('');
                                  }}
                                >
                                  {person.isSuspended ? 'Reactivate' : 'Suspend'}
                                </Button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <Pagination
                page={pagination.page}
                pages={pagination.totalPages}
                onPage={(next) => setPage(next)}
              />

              <PanelFooter
                left="Suspended accounts have active sessions revoked immediately"
                right={`${users.length} of ${pagination.total} shown`}
              />
            </Panel>
          </>
        )}
      </div>

      <ConfirmModal
        open={Boolean(target)}
        title={`${target?.isSuspended ? 'Reactivate' : 'Suspend'} ${target?.email || 'account'}?`}
        description={
          target?.isSuspended
            ? 'This account will be able to sign in again immediately.'
            : 'Active refresh sessions will be revoked and the user will be signed out.'
        }
        confirmLabel={target?.isSuspended ? 'Reactivate account' : 'Suspend account'}
        confirmKind={target?.isSuspended ? 'primary' : 'danger'}
        busy={saving}
        onConfirm={submitSuspend}
        onClose={() => setTarget(null)}
      >
        {!target?.isSuspended && (
          <Field label="Reason (optional)">
            <input
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Abuse, testing, or policy reason"
            />
          </Field>
        )}
      </ConfirmModal>
    </Shell>
  );
}

function formatStatusLabel(value = 'unknown') {
  const s = String(value || 'unknown');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function Infra({ icon: Icon, name, value, detail }) {
  return (
    <div className="infra-item">
      <span className="infra-icon">
        <Icon size={16} aria-hidden="true" />
      </span>
      <div>
        <b>{name}</b>
        <small>{detail || 'Readiness probe'}</small>
      </div>
      <Badge tone={statusTone(value)}>{formatStatusLabel(value)}</Badge>
    </div>
  );
}
