import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Terminal,
  Webhook,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { buildCurlSnippet, formatRelativeTime } from '../lib/format.js';
import { useToast } from '../context/ToastContext.jsx';
import { AppShell } from '../components/layout/AppShell.jsx';
import { Button } from '../components/ui/Button.jsx';
import { CopyButton } from '../components/ui/CopyButton.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { EndpointModal } from '../components/endpoints/EndpointModal.jsx';
import { SecretOnceBanner } from '../components/endpoints/SecretOnceBanner.jsx';

export function DashboardPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [endpoints, setEndpoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [secretBanner, setSecretBanner] = useState(null);

  const loadEndpoints = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.listEndpoints();
      setEndpoints(res.data || []);
    } catch (err) {
      toast.error(err.message || 'Failed to load endpoints');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    loadEndpoints();
  }, [loadEndpoints]);

  async function handleCreate(payload) {
    setCreating(true);
    try {
      const res = await api.createEndpoint(payload);
      const created = res.data?.endpoint;
      const secretOnce = res.data?.secretOnce;
      setCreateOpen(false);
      if (created) {
        setEndpoints((prev) => [created, ...prev]);
        setSecretBanner({ secret: secretOnce, endpointName: created.name });
        toast.success(`Endpoint "${created.name}" created`);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to create endpoint');
    } finally {
      setCreating(false);
    }
  }

  async function handleToggle(e, ep) {
    e.preventDefault();
    e.stopPropagation();
    try {
      const res = await api.toggleEndpoint(ep.id, !ep.isEnabled);
      const updated = res.data?.endpoint;
      setEndpoints((prev) => prev.map((item) => (item.id === ep.id ? updated : item)));
      toast.success(`${ep.name} ${updated.isEnabled ? 'enabled' : 'paused'}`);
    } catch (err) {
      toast.error(err.message || 'Failed to toggle endpoint');
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return endpoints;
    return endpoints.filter(
      (ep) =>
        ep.name?.toLowerCase().includes(q) ||
        ep.slug?.toLowerCase().includes(q) ||
        ep.description?.toLowerCase().includes(q)
    );
  }, [endpoints, search]);

  const stats = useMemo(() => {
    const activeCount = endpoints.filter((e) => e.isEnabled).length;
    const totalEvents = endpoints.reduce((sum, e) => sum + (e.eventCount || 0), 0);
    const hmacEnabled = endpoints.filter((e) => e.signatureConfig?.enabled).length;
    return { total: endpoints.length, activeCount, totalEvents, hmacEnabled };
  }, [endpoints]);

  return (
    <AppShell
      breadcrumbs={<span className="text-slate-200 font-medium">Endpoints</span>}
      topbarRight={
        <>
          <Button variant="secondary" size="sm" onClick={() => loadEndpoints(true)} loading={refreshing}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
          <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="w-3.5 h-3.5" />
            New endpoint
          </Button>
        </>
      }
    >
      <div className="mx-auto max-w-7xl px-4 lg:px-6 py-6 space-y-5">
        {secretBanner && (
          <SecretOnceBanner
            secret={secretBanner.secret}
            endpointName={secretBanner.endpointName}
            onDismiss={() => setSecretBanner(null)}
          />
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-white tracking-tight">Webhook Endpoints</h1>
            <p className="mt-1 text-xs text-slate-400">
              Create capture URLs, inspect live payloads over WebSocket, validate schemas, and replay deliveries.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter endpoints…"
              aria-label="Filter endpoints"
              className="w-full rounded-lg border border-[#2b374d] bg-[#0d1118] pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-[#1e2736] bg-[#0d1118] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>Endpoints</span>
              <Webhook className="w-3.5 h-3.5 text-slate-500" />
            </div>
            <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums">{stats.total}</p>
          </div>
          <div className="rounded-lg border border-[#1e2736] bg-[#0d1118] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>Active</span>
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
            </div>
            <p className="mt-1.5 font-mono text-xl font-semibold text-emerald-300 tabular-nums">{stats.activeCount}</p>
          </div>
          <div className="rounded-lg border border-[#1e2736] bg-[#0d1118] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>Captured events</span>
              <Activity className="w-3.5 h-3.5 text-slate-500" />
            </div>
            <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums">
              {stats.totalEvents.toLocaleString()}
            </p>
          </div>
          <div className="rounded-lg border border-[#1e2736] bg-[#0d1118] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>HMAC protected</span>
              <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
            </div>
            <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums">{stats.hmacEnabled}</p>
          </div>
        </div>

        {/* Endpoint list */}
        {loading ? (
          <Spinner label="Loading endpoints…" />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Webhook}
            title={endpoints.length === 0 ? 'No webhook endpoints yet' : 'No matching endpoints'}
            description={
              endpoints.length === 0
                ? 'Create your first endpoint to get a unique ingestion URL and start capturing incoming webhooks in real time.'
                : 'Try adjusting your search query.'
            }
            action={
              endpoints.length === 0 && (
                <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="w-3.5 h-3.5" />
                  Create first endpoint
                </Button>
              )
            }
          />
        ) : (
          <div className="grid gap-3">
            {filtered.map((ep) => {
              const curl = buildCurlSnippet(ep.webhookUrl, {
                signatureHeader: ep.signatureConfig?.headerName,
                hasSignature: ep.signatureConfig?.enabled,
              });

              return (
                <div
                  key={ep.id}
                  onClick={() => navigate(`/endpoints/${ep.id}`)}
                  className="group rounded-xl border border-[#1e2736] bg-[#0d1118] hover:border-[#2b374d] hover:bg-[#101620] transition-colors p-4 cursor-pointer"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${
                            ep.isEnabled
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                              : 'border-slate-700 bg-slate-800/60 text-slate-400'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              ep.isEnabled ? 'bg-emerald-400' : 'bg-slate-500'
                            }`}
                          />
                          {ep.isEnabled ? 'active' : 'paused'}
                        </span>
                        <Link
                          to={`/endpoints/${ep.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="text-sm font-semibold text-white group-hover:text-emerald-300 transition-colors inline-flex items-center gap-1"
                        >
                          {ep.name}
                          <ArrowUpRight className="w-3.5 h-3.5 opacity-60" />
                        </Link>
                        {ep.signatureConfig?.enabled && (
                          <span className="inline-flex items-center gap-1 rounded border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                            <ShieldCheck className="w-3 h-3" />
                            HMAC
                          </span>
                        )}
                        {(ep.validationRules?.length || 0) > 0 && (
                          <span className="rounded border border-violet-500/25 bg-violet-500/10 px-1.5 py-0.5 font-mono text-[10px] text-violet-300">
                            {ep.validationRules.length} rules
                          </span>
                        )}
                      </div>

                      {ep.description && (
                        <p className="text-xs text-slate-400 truncate max-w-2xl">{ep.description}</p>
                      )}

                      <div className="flex items-center gap-2 flex-wrap pt-0.5">
                        <code className="rounded border border-[#1e2736] bg-[#090c12] px-2 py-1 font-mono text-[11px] text-slate-300 truncate max-w-full sm:max-w-lg">
                          {ep.webhookUrl}
                        </code>
                        <CopyButton
                          value={ep.webhookUrl}
                          size="xs"
                          label="URL"
                          successMessage="Webhook URL copied"
                        />
                        <CopyButton
                          value={curl}
                          size="xs"
                          label="cURL"
                          successMessage="Test cURL command copied"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0 border-t md:border-t-0 border-[#1e2736] pt-3 md:pt-0">
                      <div className="text-left md:text-right font-mono tabular-nums">
                        <p className="text-xs font-semibold text-white">
                          {(ep.eventCount || 0).toLocaleString()} events
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Last: {formatRelativeTime(ep.lastEventAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={(e) => handleToggle(e, ep)}
                        >
                          {ep.isEnabled ? 'Pause' : 'Enable'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/endpoints/${ep.id}`);
                          }}
                          title="Open inspector"
                        >
                          <Terminal className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <EndpointModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreate}
        submitting={creating}
      />
    </AppShell>
  );
}
