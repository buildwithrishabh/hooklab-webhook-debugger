import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowRight, Plus, RefreshCw, ShieldCheck, Webhook, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useToast } from '../state/toast.jsx';
import {
  Badge,
  Button,
  Copy as CopyText,
  Empty,
  ErrorBlock,
  PageHeader,
  Panel,
  PanelFooter,
  PanelHeader,
  SearchInput,
  SkeletonList,
  StatCard,
  relative,
} from '../components/ui.jsx';
import { Shell } from '../components/shell.jsx';
import { EndpointForm } from '../components/endpoint-form.jsx';

export function Dashboard() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [open, setOpen] = useState(false);
  const [secret, setSecret] = useState(null);
  const toast = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const r = await api.endpoints();
      setItems(r.data || []);
    } catch (e) {
      setLoadError(e.message);
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === 'enabled' && !item.isEnabled) return false;
      if (statusFilter === 'paused' && item.isEnabled) return false;
      if (!q) return true;
      return `${item.name} ${item.slug} ${item.description || ''}`.toLowerCase().includes(q);
    });
  }, [items, search, statusFilter]);

  async function create(payload) {
    setBusy(true);
    try {
      const r = await api.createEndpoint(payload);
      setItems((old) => [r.data.endpoint, ...old]);
      setSecret({ name: r.data.endpoint.name, value: r.data.secretOnce });
      setOpen(false);
      toast.success('Endpoint created. Save the signing secret now.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(event, item) {
    event.preventDefault();
    event.stopPropagation();
    if (togglingId) return;
    setTogglingId(item.id);
    try {
      const r = await api.toggleEndpoint(item.id, !item.isEnabled);
      setItems((old) => old.map((x) => (x.id === item.id ? r.data.endpoint : x)));
      toast.success(`${item.name} ${r.data.endpoint.isEnabled ? 'enabled' : 'paused'}.`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setTogglingId(null);
    }
  }

  const totalEvents = items.reduce((n, x) => n + (x.eventCount || 0), 0);
  const signed = items.filter((x) => x.signatureConfig?.enabled).length;
  const enabled = items.filter((x) => x.isEnabled).length;

  return (
    <Shell
      title="Endpoints"
      actions={
        <>
          <Button onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'icon-spin' : ''} aria-hidden="true" />
            Refresh
          </Button>
          <Button kind="primary" onClick={() => setOpen(true)}>
            <Plus size={15} aria-hidden="true" />
            New endpoint
          </Button>
        </>
      }
    >
      <div className="page-wrap">
        <PageHeader
          title="Endpoints"
          description="Capture incoming webhooks, verify signatures, and replay deliveries safely."
        />

        <div className="stat-grid">
          <StatCard
            label="Enabled endpoints"
            value={enabled}
            suffix={`/ ${items.length}`}
            detail="Currently active webhook receivers"
            icon={Webhook}
          />
          <StatCard
            label="Events captured"
            value={totalEvents}
            detail="Total events stored across endpoints"
            icon={Activity}
          />
          <StatCard
            label="Signed endpoints"
            value={signed}
            detail="Endpoints with HMAC verification"
            icon={ShieldCheck}
          />
        </div>

        {secret && (
          <div className="secret-banner" role="status">
            <div className="secret-icon">
              <ShieldCheck size={18} />
            </div>
            <div className="secret-copy">
              <strong>Signing secret for {secret.name}</strong>
              <p>
                This secret is shown once. Copy it into your provider&apos;s webhook settings before
                dismissing.
              </p>
              <code>{secret.value}</code>
            </div>
            <CopyText value={secret.value} label="Copy signing secret">Copy secret</CopyText>
            <button type="button" className="dismiss" onClick={() => setSecret(null)} aria-label="Dismiss signing secret banner">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}

        {loadError && (
          <div className="tab-error-banner">
            <ErrorBlock error={loadError} />
            <Button size="small" onClick={load}>
              Retry
            </Button>
          </div>
        )}

        <Panel>
          <PanelHeader
            title="Endpoints"
            description="All registered webhook receiver endpoints"
            right={
              <>
                <div className="filter-pills" role="group" aria-label="Filter by status">
                  {[
                    ['all', 'All'],
                    ['enabled', 'Enabled'],
                    ['paused', 'Paused'],
                  ].map(([value, label]) => (
                    <button
                      type="button"
                      key={value}
                      aria-pressed={statusFilter === value}
                      className={statusFilter === value ? 'active' : ''}
                      onClick={() => setStatusFilter(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Filter by name or slug"
                  label="Filter endpoints"
                />
              </>
            }
          />

          {loading ? (
            <div className="panel-pad">
              <SkeletonList rows={3} />
            </div>
          ) : loadError ? (
            <div className="table-empty">
              Unable to load endpoints. Use Retry above once the API is available.
            </div>
          ) : filtered.length === 0 ? (
            <div className="panel-pad panel-pad-empty">
              <Empty
                icon={Webhook}
                title={items.length ? 'No endpoints match' : 'Create your first endpoint'}
                text={
                  items.length
                    ? 'Try another search term or status filter.'
                    : 'Get a dedicated webhook URL in seconds. Point Stripe, GitHub, or curl at it to inspect payloads live.'
                }
                action={
                  items.length ? (
                    <Button
                      onClick={() => {
                        setSearch('');
                        setStatusFilter('all');
                      }}
                    >
                      Clear filters
                    </Button>
                  ) : (
                    <Button kind="primary" onClick={() => setOpen(true)}>
                      <Plus size={15} aria-hidden="true" />
                      New endpoint
                    </Button>
                  )
                }
              />
            </div>
          ) : (
            <div className="ep-panel-list" role="list">
              {filtered.map((item) => (
                <div className="ep-panel-row" role="listitem" key={item.id}>
                  <div className="ep-panel-row-grid">
                    <div className="ep-panel-main">
                      <span className="ep-panel-row-title">
                        <span
                          className={`ep-status ${item.isEnabled ? 'on' : 'off'}`}
                          aria-hidden="true"
                        />
                        <Link className="ep-panel-row-link" to={`/endpoints/${item.id}`}>
                          <span className="ep-panel-row-name">{item.name}</span>
                        </Link>
                        <Badge tone={item.isEnabled ? 'good' : 'neutral'}>
                          {item.isEnabled ? 'Enabled' : 'Paused'}
                        </Badge>
                        {item.signatureConfig?.enabled && <Badge tone="accent">HMAC</Badge>}
                      </span>
                      {item.description && <p className="ep-panel-desc">{item.description}</p>}
                      <span className="ep-panel-url" title={item.webhookUrl}>
                        <code>{item.webhookUrl}</code>
                        <CopyText value={item.webhookUrl} label={`Copy webhook URL for ${item.name}`}>
                          Copy
                        </CopyText>
                      </span>
                    </div>

                    <span className="ep-panel-row-count">
                      <b>{(item.eventCount || 0).toLocaleString()}</b> events
                    </span>
                    <span className="ep-panel-row-time">{relative(item.lastEventAt)}</span>
                    <span className="ep-panel-row-action">
                      <Button
                        size="small"
                        className="ep-toggle-btn"
                        loading={togglingId === item.id}
                        disabled={togglingId !== null && togglingId !== item.id}
                        onClick={(e) => toggle(e, item)}
                      >
                        {item.isEnabled ? 'Pause' : 'Enable'}
                      </Button>
                      <ArrowRight size={14} className="event-row-arrow" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <PanelFooter
            left="Events expire automatically based on each endpoint's retention setting"
            right={`${filtered.length} of ${items.length} shown`}
          />
        </Panel>
      </div>

      <EndpointForm open={open} busy={busy} onClose={() => setOpen(false)} onSave={create} />
    </Shell>
  );
}
