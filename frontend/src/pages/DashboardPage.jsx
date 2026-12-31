import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Plus, RefreshCw, Search, ShieldCheck, Webhook } from 'lucide-react';
import { api } from '../lib/api.js';
import { buildCurlSnippet, formatRelativeTime } from '../lib/format.js';
import { useToast } from '../context/ToastContext.jsx';
import { AppShell } from '../components/layout/AppShell.jsx';
import { Button } from '../components/ui/Button.jsx';
import { CopyButton } from '../components/ui/CopyButton.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { EndpointListSkeleton } from '../components/ui/Skeleton.jsx';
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
      toast.error(err.message || 'Failed to update endpoint');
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
      breadcrumbs={
        <div className="flex items-center gap-2">
          <span className="text-zinc-500">Workspace</span>
          <span className="text-zinc-600">/</span>
          <span className="text-zinc-100 font-medium">Endpoints</span>
        </div>
      }
      topbarRight={
        <>
          <Button variant="ghost" size="sm" onClick={() => loadEndpoints(true)} loading={refreshing}>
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
      <div className="mx-auto max-w-6xl px-4 lg:px-8 py-6 space-y-6">
        {secretBanner && (
          <SecretOnceBanner
            secret={secretBanner.secret}
            endpointName={secretBanner.endpointName}
            onDismiss={() => setSecretBanner(null)}
          />
        )}

        {/* Header + Compact Summary Stat Strip */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-zinc-100 tracking-[-0.025em]">
              Webhook Endpoints
            </h1>
            <p className="mt-1 text-[13px] text-zinc-400">
              Create a URL to catch incoming webhooks, verify signatures, and resend events safely.
            </p>
          </div>

          <div className="grid grid-cols-4 gap-2 shrink-0">
            {[
              { label: 'Total', value: stats.total.toLocaleString(), tone: 'text-zinc-100' },
              { label: 'Active', value: stats.activeCount.toLocaleString(), tone: 'text-emerald-400' },
              { label: 'Events', value: stats.totalEvents.toLocaleString(), tone: 'text-zinc-100' },
              { label: 'Signed', value: stats.hmacEnabled.toLocaleString(), tone: 'text-sky-400' },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-lg border border-white/[0.08] bg-[#141417] px-3 py-2 text-left min-w-[72px]"
              >
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  {s.label}
                </p>
                <p className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${s.tone}`}>
                  {s.value}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Search toolbar */}
        <div className="flex items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter endpoints…"
              aria-label="Filter endpoints"
              className="w-full rounded-md border border-white/[0.1] bg-[#0f0f11] pl-8 pr-3 py-1.5 text-[12.5px] text-zinc-100 placeholder-zinc-500 focus:border-[#eab308] focus:outline-none transition-colors"
            />
          </div>
          <span className="hidden sm:inline font-mono text-[11px] text-zinc-500 tabular-nums">
            {filtered.length} shown
          </span>
        </div>

        {/* Table (desktop) + Cards (mobile) */}
        {loading ? (
          <EndpointListSkeleton count={4} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Webhook}
            title={endpoints.length === 0 ? 'No webhook endpoints yet' : 'No matching endpoints'}
            description={
              endpoints.length === 0
                ? 'Create your first endpoint to get a webhook URL and start seeing incoming requests live.'
                : 'Try a different search term.'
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
          <>
            {/* Desktop Table */}
            <div className="hidden md:block rounded-xl border border-white/[0.08] bg-[#141417] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.08] bg-[#0f0f11] font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                      <th className="px-4 py-2.5 font-medium">Endpoint</th>
                      <th className="px-4 py-2.5 font-medium">Webhook URL</th>
                      <th className="px-4 py-2.5 font-medium">Checks</th>
                      <th className="px-4 py-2.5 font-medium text-right">Events</th>
                      <th className="px-4 py-2.5 font-medium text-right">Last seen</th>
                      <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filtered.map((ep) => {
                      const curl = buildCurlSnippet(ep.webhookUrl, {
                        signatureHeader: ep.signatureConfig?.headerName,
                        hasSignature: ep.signatureConfig?.enabled,
                      });

                      return (
                        <tr
                          key={ep.id}
                          onClick={() => navigate(`/endpoints/${ep.id}`)}
                          className="group hover:bg-[#1c1c20]/70 transition-colors duration-150 cursor-pointer"
                        >
                          <td className="px-4 py-3.5 align-middle max-w-[300px]">
                            <div className="flex items-start gap-2.5">
                              <span
                                title={ep.isEnabled ? 'Active' : 'Paused'}
                                className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                                  ep.isEnabled ? 'bg-emerald-400' : 'bg-zinc-600'
                                }`}
                              />
                              <div className="min-w-0">
                                <Link
                                  to={`/endpoints/${ep.id}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="text-[13px] font-medium text-zinc-100 group-hover:text-white transition-colors inline-flex items-center gap-1"
                                >
                                  {ep.name}
                                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </Link>
                                {ep.description && (
                                  <p className="mt-0.5 text-[12px] text-zinc-400 truncate">
                                    {ep.description}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-middle">
                            <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                              <code className="font-mono text-[11.5px] text-zinc-300 truncate max-w-[230px]">
                                /hooks/{ep.slug}
                              </code>
                              <CopyButton
                                value={ep.webhookUrl}
                                size="xs"
                                successMessage="Webhook URL copied"
                              />
                              <CopyButton
                                value={curl}
                                size="xs"
                                label="cURL"
                                successMessage="Test cURL copied"
                              />
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              {ep.signatureConfig?.enabled ? (
                                <span className="inline-flex items-center gap-1 rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10.5px] text-emerald-300">
                                  <ShieldCheck className="w-3 h-3" />
                                  HMAC
                                </span>
                              ) : (
                                <span className="font-mono text-[11px] text-zinc-500">—</span>
                              )}
                              {(ep.validationRules?.length || 0) > 0 && (
                                <span className="rounded border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10.5px] text-sky-300 tabular-nums">
                                  {ep.validationRules.length} {ep.validationRules.length === 1 ? 'rule' : 'rules'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-middle text-right font-mono text-[12px] text-zinc-100 tabular-nums">
                            {(ep.eventCount || 0).toLocaleString()}
                          </td>
                          <td className="px-4 py-3.5 align-middle text-right font-mono text-[11.5px] text-zinc-400 tabular-nums whitespace-nowrap">
                            {formatRelativeTime(ep.lastEventAt)}
                          </td>
                          <td className="px-4 py-3.5 align-middle text-right">
                            <Button
                              variant="secondary"
                              size="xs"
                              onClick={(e) => handleToggle(e, ep)}
                            >
                              {ep.isEnabled ? 'Pause' : 'Enable'}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden space-y-2.5">
              {filtered.map((ep) => (
                <div
                  key={ep.id}
                  onClick={() => navigate(`/endpoints/${ep.id}`)}
                  className="rounded-xl border border-white/[0.08] bg-[#141417] p-4 space-y-3 cursor-pointer hover:border-white/[0.16] transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${ep.isEnabled ? 'bg-emerald-400' : 'bg-zinc-600'}`} />
                        <span className="text-[13.5px] font-medium text-zinc-100 truncate">{ep.name}</span>
                      </div>
                      {ep.description && (
                        <p className="mt-1 text-[12px] text-zinc-400">{ep.description}</p>
                      )}
                    </div>
                    <Button variant="secondary" size="xs" onClick={(e) => handleToggle(e, ep)}>
                      {ep.isEnabled ? 'Pause' : 'Enable'}
                    </Button>
                  </div>
                  <code className="block font-mono text-[11px] text-zinc-300 truncate rounded bg-[#09090b] px-2.5 py-1.5 border border-white/[0.06]">
                    /hooks/{ep.slug}
                  </code>
                  <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 tabular-nums">
                    <span>{(ep.eventCount || 0).toLocaleString()} events</span>
                    <span>{formatRelativeTime(ep.lastEventAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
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
