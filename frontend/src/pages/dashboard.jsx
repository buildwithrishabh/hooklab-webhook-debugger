import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  Plus,
  RefreshCw,
  ShieldCheck,
  Webhook,
} from 'lucide-react';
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
  SearchInput,
  SkeletonList,
  StatCard,
  time,
} from '../components/ui.jsx';
import { Shell } from '../components/shell.jsx';
import { EndpointForm } from '../components/endpoint-form.jsx';

export function Dashboard() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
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
    try {
      const r = await api.toggleEndpoint(item.id, !item.isEnabled);
      setItems((old) => old.map((x) => (x.id === item.id ? r.data.endpoint : x)));
      toast.success(`${item.name} ${r.data.endpoint.isEnabled ? 'enabled' : 'paused'}.`);
    } catch (e) {
      toast.error(e.message);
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
            <RefreshCw size={14} />
            Refresh
          </Button>
          <Button kind="primary" onClick={() => setOpen(true)}>
            <Plus size={15} />
            New endpoint
          </Button>
        </>
      }
    >
      <div className="page-wrap">
        <PageHeader
          eyebrow="YOUR RECEIVERS"
          title="Endpoints"
          description="Create, monitor, and debug webhook receiver URLs across your workspace."
        />

        <div className="stat-grid">
          <StatCard
            label="Enabled endpoints"
            value={enabled}
            detail={`of ${items.length} total receivers`}
            icon={Activity}
          />
          <StatCard
            label="Events captured"
            value={totalEvents}
            detail="Across all your endpoints"
            icon={ArrowDownRight}
          />
          <StatCard
            label="Signature checks"
            value={signed}
            detail="Endpoints using HMAC-SHA256"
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
                This secret is shown once. Copy it into your provider’s webhook settings before
                dismissing.
              </p>
              <code>{secret.value}</code>
            </div>
            <CopyText value={secret.value}>Copy secret</CopyText>
            <button className="dismiss" onClick={() => setSecret(null)} aria-label="Dismiss">
              ×
            </button>
          </div>
        )}

        {loadError && (
          <div style={{ marginBottom: 18 }}>
            <ErrorBlock error={loadError} />
          </div>
        )}

        <div className="list-toolbar">
          <div>
            <h2>
              All endpoints <span>{filtered.length}</span>
            </h2>
            <p>Select a receiver to inspect its live event stream and replay history.</p>
          </div>

          <div className="toolbar-filters">
            <div className="filter-pills" role="group" aria-label="Filter by status">
              {[
                ['all', 'All'],
                ['enabled', 'Enabled'],
                ['paused', 'Paused'],
              ].map(([value, label]) => (
                <button
                  type="button"
                  key={value}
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
          </div>
        </div>

        {loading ? (
          <SkeletonList rows={3} />
        ) : filtered.length === 0 ? (
          <Empty
            icon={Webhook}
            title={items.length ? 'No endpoints match' : 'Nothing receiving yet'}
            text={
              items.length
                ? 'Try another search term or status filter.'
                : 'Create an endpoint to get a webhook URL and start capturing requests live.'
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
                  <Plus size={15} />
                  Create endpoint
                </Button>
              )
            }
          />
        ) : (
          <div className="ep-table-shell">
            <div className="ep-table-head" aria-hidden="true">
              <span>ENDPOINT</span>
              <span>RECEIVER URL</span>
              <span>EVENTS</span>
              <span>SIGNATURE</span>
              <span>LAST REQUEST</span>
              <span className="align-right">ACTIONS</span>
            </div>
            <div className="endpoint-list">
              {filtered.map((item) => (
                <Link className="endpoint-card" to={`/endpoints/${item.id}`} key={item.id}>
                  <div className="ep-main">
                    <span
                      className={`ep-status ${item.isEnabled ? 'on' : 'off'}`}
                      title={item.isEnabled ? 'Enabled' : 'Paused'}
                    />
                    <div className="ep-title">
                      <div className="ep-name">
                        <span>{item.name}</span>
                        <ArrowRight size={13} />
                      </div>
                      <p title={item.description || ''}>
                        {item.description || 'No description provided'}
                      </p>
                    </div>
                  </div>

                  <div className="ep-url-pill" title={item.webhookUrl}>
                    <code>{item.webhookUrl}</code>
                    <CopyText value={item.webhookUrl}>Copy</CopyText>
                  </div>

                  <div className="ep-cell ep-num">
                    <strong>{(item.eventCount || 0).toLocaleString()}</strong>
                  </div>

                  <div className="ep-cell">
                    {item.signatureConfig?.enabled ? (
                      <Badge tone="good">Verified</Badge>
                    ) : (
                      <Badge>Off</Badge>
                    )}
                  </div>

                  <div className="ep-cell ep-last">
                    <span>{time(item.lastEventAt)}</span>
                  </div>

                  <div className="ep-actions">
                    <Button size="small" onClick={(e) => toggle(e, item)}>
                      {item.isEnabled ? 'Pause' : 'Enable'}
                    </Button>
                    <span className="ep-open" aria-hidden="true">
                      <ArrowRight size={14} />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="tip-line">
          <span className="tip-mark">i</span>
          <span>
            Captured payloads are retained per endpoint and automatically purged after expiration.
          </span>
          <Link to="/settings">
            Account details
            <ArrowRight size={13} />
          </Link>
        </div>
      </div>

      <EndpointForm open={open} busy={busy} onClose={() => setOpen(false)} onSave={create} />
    </Shell>
  );
}
