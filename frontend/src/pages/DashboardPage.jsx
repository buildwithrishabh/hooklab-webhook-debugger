import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Plus, RefreshCw, Search, Webhook } from 'lucide-react';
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
      breadcrumbs={<span className="text-[#F2F4F8] font-medium">Endpoints</span>}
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

        {/* Calm header + inline metrics (no card clutter) */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#22252B] pb-5">
          <div>
            <h1 className="text-[18px] font-semibold text-[#F2F4F8] tracking-[-0.02em]">
              Endpoints
            </h1>
            <p className="mt-1 text-[13px] text-[#A1A8B3]">
              Create a webhook URL to catch incoming requests, check their data, and resend them safely.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px] tabular-nums">
            <div>
              <span className="text-[#7E8694]">Total </span>
              <span className="font-mono font-medium text-[#F2F4F8]">{stats.total}</span>
            </div>
            <div>
              <span className="text-[#7E8694]">Active </span>
              <span className="font-mono font-medium text-[#FACC15]">{stats.activeCount}</span>
            </div>
            <div>
              <span className="text-[#7E8694]">Events </span>
              <span className="font-mono font-medium text-[#F2F4F8]">{stats.totalEvents.toLocaleString()}</span>
            </div>
            <div>
              <span className="text-[#7E8694]">Signed </span>
              <span className="font-mono font-medium text-[#F2F4F8]">{stats.hmacEnabled}</span>
            </div>
          </div>
        </div>

        {/* Search toolbar */}
        <div className="flex items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-[#7E8694] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter endpoints…"
              aria-label="Filter endpoints"
              className="w-full rounded border border-[#22252B] bg-[#111317] pl-8 pr-3 py-1.5 text-[12.5px] text-[#F2F4F8] placeholder-[#6B7280] focus:border-[#EAB308] focus:outline-none transition-colors"
            />
          </div>
          <span className="hidden sm:inline font-mono text-[11px] text-[#7E8694] tabular-nums">
            {filtered.length} shown
          </span>
        </div>

        {/* Clean hairline table (no nested boxes) */}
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
          <div className="overflow-x-auto border-t border-[#22252B]">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#22252B] text-[11px] font-medium text-[#7E8694]">
                  <th className="py-2.5 pr-4 font-medium">Endpoint</th>
                  <th className="py-2.5 pr-4 font-medium">Webhook URL</th>
                  <th className="py-2.5 pr-4 font-medium">Checks</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Events</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Last seen</th>
                  <th className="py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#22252B]">
                {filtered.map((ep) => {
                  const curl = buildCurlSnippet(ep.webhookUrl, {
                    signatureHeader: ep.signatureConfig?.headerName,
                    hasSignature: ep.signatureConfig?.enabled,
                  });

                  return (
                    <tr
                      key={ep.id}
                      onClick={() => navigate(`/endpoints/${ep.id}`)}
                      className="group hover:bg-[#111317] transition-colors cursor-pointer"
                    >
                      <td className="py-3 pr-4 align-middle">
                        <div className="flex items-center gap-2.5">
                          <span
                            title={ep.isEnabled ? 'Active' : 'Paused'}
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              ep.isEnabled ? 'bg-[#EAB308]' : 'bg-[#4B5563]'
                            }`}
                          />
                          <div className="min-w-0">
                            <Link
                              to={`/endpoints/${ep.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="text-[13px] font-medium text-[#F2F4F8] group-hover:text-[#FACC15] transition-colors inline-flex items-center gap-1"
                            >
                              {ep.name}
                              <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-70 transition-opacity" />
                            </Link>
                            {ep.description && (
                              <p className="text-[11.5px] text-[#7E8694] truncate max-w-[240px]">
                                {ep.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4 align-middle">
                        <div className="flex items-center gap-1.5">
                          <code className="font-mono text-[11.5px] text-[#A1A8B3] truncate max-w-[260px]">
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
                      <td className="py-3 pr-4 align-middle font-mono text-[11px] text-[#7E8694] whitespace-nowrap">
                        {ep.signatureConfig?.enabled ? (
                          <span className="text-[#FACC15]">HMAC</span>
                        ) : (
                          <span>—</span>
                        )}
                        {(ep.validationRules?.length || 0) > 0 && (
                          <span className="ml-2 text-[#A1A8B3]">
                            {ep.validationRules.length} rules
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 align-middle text-right font-mono text-[12px] text-[#F2F4F8] tabular-nums">
                        {(ep.eventCount || 0).toLocaleString()}
                      </td>
                      <td className="py-3 pr-4 align-middle text-right font-mono text-[11.5px] text-[#7E8694] tabular-nums whitespace-nowrap">
                        {formatRelativeTime(ep.lastEventAt)}
                      </td>
                      <td className="py-3 align-middle text-right">
                        <button
                          type="button"
                          onClick={(e) => handleToggle(e, ep)}
                          className="font-mono text-[11px] text-[#A1A8B3] hover:text-[#F2F4F8] px-2 py-1 rounded hover:bg-[#1E2128] transition-colors"
                        >
                          {ep.isEnabled ? 'Pause' : 'Enable'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
