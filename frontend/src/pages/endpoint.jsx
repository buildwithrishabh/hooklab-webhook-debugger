import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  Clock,
  GitCompare,
  KeyRound,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Webhook,
  X,
} from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, getToken } from '../lib/api.js';
import { useToast } from '../state/toast.jsx';
import {
  Badge,
  Button,
  ConfirmModal,
  Copy as CopyText,
  Empty,
  ErrorBlock,
  Field,
  IconButton,
  JsonBlock,
  MethodBadge,
  Modal,
  Pagination,
  Panel,
  PanelHeader,
  SearchInput,
  Select,
  SkeletonList,
  Spinner,
  StatCard,
  Tabs,
  relative,
  shortId,
  statusTone,
  time,
} from '../components/ui.jsx';
import { EndpointForm } from '../components/endpoint-form.jsx';
import { Shell } from '../components/shell.jsx';

const METHODS = ['', 'POST', 'GET', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

const STATUS_LABELS = {
  not_configured: 'Not configured',
  skipped_non_json: 'Skipped',
  in_progress: 'In progress',
  valid: 'Valid',
  invalid: 'Invalid',
  missing: 'Missing',
  queued: 'Queued',
  succeeded: 'Succeeded',
  failed: 'Failed',
};

function formatStatus(value) {
  if (!value) return '—';
  return STATUS_LABELS[value] || String(value).replace(/_/g, ' ');
}

function shortTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return '—';
  const delta = Date.now() - date.getTime();
  if (delta >= 0 && delta < 86400000 * 2) return relative(value);
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
}

function dateValue(value, end = false) {
  if (!value) return undefined;
  return new Date(`${value}T${end ? '23:59:59.999' : '00:00:00'}`).toISOString();
}

function LabelValue({ label, children }) {
  return (
    <div className="inspect-kv">
      <span>{label}</span>
      <div>{children}</div>
    </div>
  );
}

export function EndpointPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [query, setQuery] = useSearchParams();

  const [endpoint, setEndpoint] = useState(null);
  const [events, setEvents] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [deliveries, setDeliveries] = useState([]);
  const [deliveryMeta, setDeliveryMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [deliveryStatus, setDeliveryStatus] = useState('');

  const [tab, setTab] = useState(query.get('tab') || 'events');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState({
    search: '',
    method: '',
    signatureStatus: '',
    validationStatus: '',
    from: '',
    to: '',
  });
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [eventsError, setEventsError] = useState('');
  const [deliveriesError, setDeliveriesError] = useState('');
  const eventsAbortRef = useRef(null);
  const deliveriesAbortRef = useRef(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(filter.search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [filter.search]);
  const [selected, setSelected] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [eventDeliveries, setEventDeliveries] = useState([]);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [compareIds, setCompareIds] = useState([]);
  const [compare, setCompare] = useState(null);

  const [editOpen, setEditOpen] = useState(false);
  const [rotateOpen, setRotateOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [secret, setSecret] = useState('');

  const [replayTarget, setReplayTarget] = useState(null);
  const [replayUrl, setReplayUrl] = useState('');
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchUrl, setBatchUrl] = useState('');
  const [deliveryDetail, setDeliveryDetail] = useState(null);
  const [socketState, setSocketState] = useState('connecting');
  const [socketNonce, setSocketNonce] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [toggling, setToggling] = useState(false);
  const searchWrapRef = useRef(null);

  const params = useMemo(
    () => ({
      page: meta.page,
      limit: 20,
      search: debouncedSearch || undefined,
      method: filter.method || undefined,
      signatureStatus: filter.signatureStatus || undefined,
      validationStatus: filter.validationStatus || undefined,
      from: dateValue(filter.from),
      to: dateValue(filter.to, true),
    }),
    [meta.page, debouncedSearch, filter.method, filter.signatureStatus, filter.validationStatus, filter.from, filter.to]
  );

  const loadEndpoint = useCallback(async () => {
    try {
      const r = await api.endpoint(id);
      setEndpoint(r.data.endpoint);
    } catch (e) {
      toast.error(e.message);
      navigate('/dashboard', { replace: true });
    } finally {
      setLoading(false);
    }
  }, [id, navigate, toast]);

  const loadEvents = useCallback(
    async (page = meta.page) => {
      eventsAbortRef.current?.abort();
      const controller = new AbortController();
      eventsAbortRef.current = controller;
      setBusy(true);
      setEventsError('');
      try {
        const r = await api.events(id, { ...params, page }, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setEvents(r.data || []);
        setMeta(r.meta || { page, totalPages: 1, total: 0 });
      } catch (e) {
        if (e.name === 'AbortError') return;
        setEventsError(e.message);
        toast.error(e.message);
      } finally {
        if (eventsAbortRef.current === controller) {
          setBusy(false);
        }
      }
    },
    [id, params, meta.page, toast]
  );

  const loadDeliveries = useCallback(
    async (page = deliveryMeta.page, status = deliveryStatus) => {
      deliveriesAbortRef.current?.abort();
      const controller = new AbortController();
      deliveriesAbortRef.current = controller;
      setBusy(true);
      setDeliveriesError('');
      try {
        const r = await api.deliveries(
          id,
          { page, limit: 20, status: status || undefined },
          { signal: controller.signal }
        );
        if (controller.signal.aborted) return;
        setDeliveries(r.data || []);
        setDeliveryMeta(r.meta || { page, totalPages: 1, total: 0 });
      } catch (e) {
        if (e.name === 'AbortError') return;
        setDeliveriesError(e.message);
        toast.error(e.message);
      } finally {
        if (deliveriesAbortRef.current === controller) {
          setBusy(false);
        }
      }
    },
    [id, deliveryMeta.page, deliveryStatus, toast]
  );

  useEffect(() => {
    return () => {
      eventsAbortRef.current?.abort();
      deliveriesAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    loadEndpoint();
  }, [loadEndpoint]);

  useEffect(() => {
    if (tab === 'events') loadEvents(1);
    else if (tab === 'deliveries') loadDeliveries(1);
    setQuery(tab === 'events' ? {} : { tab }, { replace: true });
  }, [
    id,
    tab,
    debouncedSearch,
    filter.method,
    filter.signatureStatus,
    filter.validationStatus,
    filter.from,
    filter.to,
    deliveryStatus,
  ]);

  useEffect(() => {
    if (!endpoint || !getToken()) return undefined;
    const configured = import.meta.env.VITE_WS_URL;
    const normalized = configured?.replace(/\/$/, '');
    const socketUrl = normalized
      ? normalized.endsWith('/ws')
        ? normalized
        : `${normalized}/ws`
      : `${window.location.origin}/ws`;

    const socket = io(socketUrl, {
      path: '/socket.io',
      auth: { token: getToken() },
      transports: ['websocket', 'polling'],
      reconnection: true,
    });

    const join = () => {
      setSocketState('live');
      socket.emit('endpoint:join', { endpointId: id }, (ack) => {
        if (!ack?.ok) setSocketState('offline');
      });
    };

    socket.on('connect', join);
    socket.on('disconnect', () => setSocketState('offline'));
    socket.on('connect_error', () => setSocketState('offline'));
    socket.on('webhook:received', (event) => {
      setEvents((old) => [event, ...old.filter((x) => x.id !== event.id)].slice(0, 20));
      setMeta((old) => ({ ...old, total: old.total + 1 }));
      setEndpoint((old) =>
        old
          ? {
              ...old,
              eventCount: (old.eventCount || 0) + 1,
              lastEventAt: event.receivedAt,
            }
          : old
      );
    });
    socket.on('delivery:updated', (delivery) => {
      setDeliveries((old) =>
        old.map((x) => (x.id === delivery.deliveryId ? { ...x, ...delivery, id: delivery.deliveryId } : x))
      );
    });

    if (socket.connected) join();

    return () => {
      socket.emit('endpoint:leave', { endpointId: id });
      socket.disconnect();
    };
  }, [id, endpoint?.id, socketNonce]);

  async function openEvent(eventId) {
    setSelected(null);
    setInspectLoading(true);
    try {
      const [e, t, d] = await Promise.all([
        api.event(eventId),
        api.timeline(eventId),
        api.eventDeliveries(eventId),
      ]);
      setSelected(e.data.event);
      setTimeline(t.data || []);
      setEventDeliveries(d.data || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setInspectLoading(false);
    }
  }

  async function batchReplay() {
    const target = batchUrl.trim() || undefined;
    if (!target && !endpoint.destinationUrl) {
      toast.error('Add a destination URL before queueing failed events.');
      return;
    }
    try {
      const r = await api.replayFailed(id, 25, target);
      toast.success(`${r.data.queuedCount} failed events queued for replay.`);
      setBatchOpen(false);
      loadDeliveries(1);
    } catch (e) {
      toast.error(e.message);
    }
  }

  async function replay() {
    if (!selected) return;
    if (!replayUrl.trim() && !endpoint.destinationUrl) {
      toast.error('Add a destination URL or configure one in endpoint settings.');
      return;
    }
    try {
      await api.replay(selected.id, replayUrl.trim() || undefined);
      toast.success('Replay queued.');
      setReplayTarget(null);
      const [t, d] = await Promise.all([api.timeline(selected.id), api.eventDeliveries(selected.id)]);
      setTimeline(t.data || []);
      setEventDeliveries(d.data || []);
      if (tab === 'deliveries') loadDeliveries(1);
    } catch (e) {
      toast.error(e.message);
    }
  }

  async function saveEndpoint(payload) {
    setBusy(true);
    try {
      const r = await api.updateEndpoint(id, payload);
      setEndpoint(r.data.endpoint);
      setEditOpen(false);
      toast.success('Endpoint updated.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmRotate() {
    setBusy(true);
    try {
      const r = await api.rotateSecret(id);
      setEndpoint(r.data.endpoint);
      setSecret(r.data.secretOnce);
      setRotateOpen(false);
      toast.success('Signing secret rotated.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api.deleteEndpoint(id);
      toast.success('Endpoint deleted.');
      navigate('/dashboard');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function doCompare() {
    try {
      const r = await api.compare(id, compareIds[0], compareIds[1]);
      setCompare(r.data);
    } catch (e) {
      toast.error(e.message);
    }
  }

  useEffect(() => {
    const onKey = (event) => {
      const tag = document.activeElement?.tagName;
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable;
      if (event.key === 'Escape' && selected && !editOpen && !rotateOpen && !deleteOpen && !replayTarget && !batchOpen && !deliveryDetail) {
        setSelected(null);
        return;
      }
      if (inField) return;
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && tab === 'events') {
        event.preventDefault();
        searchWrapRef.current?.querySelector('input')?.focus();
        return;
      }
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && selected && tab === 'events' && events.length > 0) {
        const idx = events.findIndex((x) => x.id === selected.id);
        if (idx === -1) return;
        const nextIdx = event.key === 'ArrowDown' ? idx + 1 : idx - 1;
        if (nextIdx >= 0 && nextIdx < events.length) {
          event.preventDefault();
          openEvent(events[nextIdx].id);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, tab, events, editOpen, rotateOpen, deleteOpen, replayTarget, batchOpen, deliveryDetail]);

  if (loading) {
    return (
      <Shell title="Endpoint">
        <div className="page-wrap">
          <SkeletonList rows={4} />
        </div>
      </Shell>
    );
  }
  if (!endpoint) return null;

  const receiver = endpoint.webhookUrl;
  const eventCountBadge = endpoint.eventCount ?? meta.total ?? 0;
  const activeFilterCount = [
    filter.method,
    filter.signatureStatus,
    filter.validationStatus,
    filter.from,
    filter.to,
  ].filter(Boolean).length;

  function clearFilters() {
    setFilter({
      search: '',
      method: '',
      signatureStatus: '',
      validationStatus: '',
      from: '',
      to: '',
    });
  }

  async function toggleEnabled() {
    if (toggling) return;
    setToggling(true);
    try {
      const r = await api.toggleEndpoint(id, !endpoint.isEnabled);
      setEndpoint(r.data.endpoint);
      toast.success(endpoint.isEnabled ? 'Endpoint paused.' : 'Endpoint enabled.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setToggling(false);
    }
  }

  return (
    <Shell
      title={endpoint.name}
      actions={
        <>
          <span
            className={`socket-label ${socketState}`}
            title={
              socketState === 'live'
                ? 'Receiving live webhook updates'
                : 'Live updates are disconnected; the API is unaffected. Refresh or retry to reconnect.'
            }
          >
            <span className={`health-dot ${socketState}`} aria-hidden="true" />
            <span className="socket-label-text">
              {socketState === 'live'
                ? 'Live'
                : socketState === 'connecting'
                  ? 'Connecting'
                  : 'Offline'}
            </span>
            {socketState === 'offline' && (
              <button
                type="button"
                className="socket-retry"
                onClick={() => {
                  setSocketState('connecting');
                  setSocketNonce((n) => n + 1);
                }}
              >
                Retry
              </button>
            )}
          </span>
          <Button
            className="ep-refresh-btn"
            aria-label="Refresh"
            onClick={() =>
              tab === 'events' ? loadEvents() : tab === 'deliveries' ? loadDeliveries() : loadEndpoint()
            }
          >
            <RefreshCw size={14} className={busy ? 'icon-spin' : ''} aria-hidden="true" />
            <span className="ep-refresh-text">Refresh</span>
          </Button>
        </>
      }
    >
      <div className="page-wrap endpoint-page">
        <div className="ep-breadcrumb">
          <Link to="/dashboard" className="ep-back-link">
            <ArrowLeft size={14} aria-hidden="true" />
            Endpoints
          </Link>
        </div>

        <header className="ep-hero">
          <div className="ep-hero-main">
            <div className="ep-hero-title-row">
              <h1>{endpoint.name}</h1>
              <Badge tone={endpoint.isEnabled ? 'good' : 'neutral'}>
                {endpoint.isEnabled ? 'Enabled' : 'Paused'}
              </Badge>
            </div>
            {endpoint.description && <p className="ep-hero-desc">{endpoint.description}</p>}
          </div>

          <div className="ep-hero-actions">
            <Button
              kind="secondary"
              loading={toggling}
              onClick={toggleEnabled}
            >
              {endpoint.isEnabled ? (
                <>
                  <Pause size={14} aria-hidden="true" />
                  Pause
                </>
              ) : (
                <>
                  <Play size={14} aria-hidden="true" />
                  Enable
                </>
              )}
            </Button>
            <Button
              kind="primary"
              onClick={() => setEditOpen(true)}
            >
              <Settings2 size={14} aria-hidden="true" />
              Edit endpoint
            </Button>
          </div>
        </header>

        <div className="ep-url-bar">
          <span className="ep-url-label">Webhook URL</span>
          <code className="ep-url-code ep-url-full" title={receiver}>{receiver}</code>
          <code className="ep-url-code ep-url-short" title={receiver}>/hooks/{endpoint.slug}</code>
          <CopyText value={receiver} label="Copy webhook URL">Copy URL</CopyText>
        </div>

        <div className="stat-grid ep-stat-grid">
          <StatCard
            label="Events captured"
            value={eventCountBadge}
            detail={
              endpoint.lastEventAt
                ? `Last received ${relative(endpoint.lastEventAt).replace(/^./, (c) => c.toLowerCase())}`
                : 'No events received yet'
            }
            icon={Activity}
          />
          <StatCard
            label="Signature verification"
            value={endpoint.signatureConfig?.enabled ? 'Enabled' : 'Off'}
            detail={
              endpoint.signatureConfig?.enabled
                ? `Header: ${endpoint.signatureConfig.headerName}`
                : 'Enable HMAC in Configuration'
            }
            icon={ShieldCheck}
          />
          <StatCard
            label="Retention"
            value={`${endpoint.retentionDays}d`}
            detail={
              endpoint.validationRules?.length
                ? `${endpoint.validationRules.length} payload rule${endpoint.validationRules.length === 1 ? '' : 's'} active`
                : 'No payload rules configured'
            }
            icon={Clock}
          />
        </div>

        {secret && (
          <div className="secret-banner" role="status">
            <div className="secret-icon">
              <ShieldCheck size={18} />
            </div>
            <div className="secret-copy">
              <strong>New signing secret</strong>
              <p>This value will not be shown again after you leave this page.</p>
              <code>{secret}</code>
            </div>
            <CopyText value={secret} label="Copy signing secret">Copy secret</CopyText>
            <button type="button" className="dismiss" onClick={() => setSecret('')} aria-label="Dismiss signing secret banner">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}

        <Tabs
          activeId={tab}
          onChange={setTab}
          label="Endpoint sections"
          items={[
            { id: 'events', label: 'Event stream', count: eventCountBadge },
            { id: 'deliveries', label: 'Deliveries', count: deliveryMeta.total > 0 ? deliveryMeta.total : false },
            { id: 'settings', label: 'Configuration' },
          ]}
        />

        {tab === 'events' && (
          <section className="stream-section">
            <div className="ep-toolbar">
              <div ref={searchWrapRef} className="ep-search-wrap">
                <SearchInput
                  value={filter.search}
                  onChange={(search) => setFilter((f) => ({ ...f, search }))}
                  placeholder="Search paths or payload (/)…"
                  label="Search events"
                />
              </div>
              <div className="ep-toolbar-actions">
                <Button
                  kind={filtersOpen || activeFilterCount > 0 ? 'secondary' : 'ghost'}
                  className={`ep-filter-toggle${filtersOpen || activeFilterCount > 0 ? ' has-active' : ''}`}
                  aria-expanded={filtersOpen}
                  onClick={() => setFiltersOpen((o) => !o)}
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  <span>Filters</span>
                  {activeFilterCount > 0 && <span className="ep-filter-count">{activeFilterCount}</span>}
                </Button>
                <Button
                  kind={compareMode ? 'secondary' : 'ghost'}
                  className={`ep-filter-toggle${compareMode ? ' has-active' : ''}`}
                  aria-pressed={compareMode}
                  onClick={() => {
                    setCompareMode((prev) => {
                      if (prev) {
                        setCompareIds([]);
                        setCompare(null);
                      }
                      return !prev;
                    });
                  }}
                >
                  <GitCompare size={14} aria-hidden="true" />
                  <span>Compare</span>
                </Button>
              </div>
            </div>

            {filtersOpen && (
              <div className="filter-panel ep-filter-drawer">
                <div className="ep-filter-grid">
                  <div className="ep-filter-field">
                    <span className="ep-filter-label">Method</span>
                    <Select
                      className="filter-select"
                      ariaLabel="HTTP method"
                      value={filter.method}
                      onChange={(method) => setFilter((f) => ({ ...f, method }))}
                      options={METHODS.map((m) => ({ value: m, label: m || 'All methods' }))}
                    />
                  </div>
                  <div className="ep-filter-field">
                    <span className="ep-filter-label">Signature</span>
                    <Select
                      className="filter-select"
                      ariaLabel="Signature result"
                      value={filter.signatureStatus}
                      onChange={(signatureStatus) => setFilter((f) => ({ ...f, signatureStatus }))}
                      options={['', 'valid', 'invalid', 'missing', 'not_configured'].map((m) => ({
                        value: m,
                        label: m ? formatStatus(m) : 'All signatures',
                      }))}
                    />
                  </div>
                  <div className="ep-filter-field">
                    <span className="ep-filter-label">Payload check</span>
                    <Select
                      className="filter-select"
                      ariaLabel="Validation result"
                      value={filter.validationStatus}
                      onChange={(validationStatus) => setFilter((f) => ({ ...f, validationStatus }))}
                      options={['', 'valid', 'invalid', 'skipped_non_json', 'not_configured'].map((m) => ({
                        value: m,
                        label: m ? formatStatus(m) : 'All payload checks',
                      }))}
                    />
                  </div>
                  <div className="ep-filter-field">
                    <span className="ep-filter-label">From date</span>
                    <input
                      className="ep-date-input"
                      type="date"
                      aria-label="From date"
                      value={filter.from}
                      onChange={(e) => setFilter((f) => ({ ...f, from: e.target.value }))}
                    />
                  </div>
                  <div className="ep-filter-field">
                    <span className="ep-filter-label">To date</span>
                    <input
                      className="ep-date-input"
                      type="date"
                      aria-label="To date"
                      value={filter.to}
                      onChange={(e) => setFilter((f) => ({ ...f, to: e.target.value }))}
                    />
                  </div>
                </div>
                {activeFilterCount > 0 && (
                  <div className="ep-filter-footer">
                    <button type="button" className="ep-clear-link" onClick={clearFilters}>
                      Clear all filters
                    </button>
                  </div>
                )}
              </div>
            )}

            {!filtersOpen && activeFilterCount > 0 && (
              <div className="ep-active-chips" role="list" aria-label="Active filters">
                {filter.method && (
                  <button type="button" className="ep-chip" onClick={() => setFilter((f) => ({ ...f, method: '' }))}>
                    Method: {filter.method} <X size={12} aria-hidden="true" />
                  </button>
                )}
                {filter.signatureStatus && (
                  <button type="button" className="ep-chip" onClick={() => setFilter((f) => ({ ...f, signatureStatus: '' }))}>
                    Signature: {formatStatus(filter.signatureStatus)} <X size={12} aria-hidden="true" />
                  </button>
                )}
                {filter.validationStatus && (
                  <button type="button" className="ep-chip" onClick={() => setFilter((f) => ({ ...f, validationStatus: '' }))}>
                    Payload: {formatStatus(filter.validationStatus)} <X size={12} aria-hidden="true" />
                  </button>
                )}
                {filter.from && (
                  <button type="button" className="ep-chip" onClick={() => setFilter((f) => ({ ...f, from: '' }))}>
                    From: {filter.from} <X size={12} aria-hidden="true" />
                  </button>
                )}
                {filter.to && (
                  <button type="button" className="ep-chip" onClick={() => setFilter((f) => ({ ...f, to: '' }))}>
                    To: {filter.to} <X size={12} aria-hidden="true" />
                  </button>
                )}
                <button type="button" className="ep-clear-link" onClick={clearFilters}>
                  Clear all
                </button>
              </div>
            )}

            {compareMode && (
              <div className="ep-compare-bar" role="region" aria-label="Compare events">
                <span className="compare-hint">
                  {compareIds.length === 0
                    ? 'Select 2 events from the list below to compare payloads.'
                    : compareIds.length === 1
                      ? '1 of 2 selected — pick one more event.'
                      : '2 events selected and ready to compare.'}
                </span>
                <div className="ep-compare-bar-actions">
                  {compareIds.length > 0 && (
                    <Button size="small" kind="ghost" onClick={() => { setCompareIds([]); setCompare(null); }}>
                      Reset
                    </Button>
                  )}
                  <Button
                    size="small"
                    kind="primary"
                    disabled={compareIds.length !== 2}
                    onClick={doCompare}
                  >
                    <GitCompare size={13} aria-hidden="true" />
                    Compare payloads
                  </Button>
                </div>
              </div>
            )}

            {compare && (
              <div className="compare-result">
                <div className="compare-head">
                  <GitCompare size={15} />
                  <b>Payload comparison</b>
                  <IconButton label="Close comparison" onClick={() => setCompare(null)}>
                    <X size={15} />
                  </IconButton>
                </div>
                <JsonBlock value={compare} />
              </div>
            )}

            {inspectLoading && (
              <div className="loading-panel">
                <Spinner label="Opening event details…" />
              </div>
            )}

            {eventsError && (
              <div className="tab-error-banner">
                <ErrorBlock error={eventsError} />
                <Button size="small" onClick={() => loadEvents()}>
                  Retry
                </Button>
              </div>
            )}

            {events.length === 0 && !busy && !eventsError ? (
              <Empty
                icon={Webhook}
                title={meta.total ? 'No matching events' : 'Waiting for your first webhook'}
                text={
                  meta.total
                    ? 'Try clearing or adjusting your active filters.'
                    : 'Send a request to the webhook URL above and it will appear here in real time.'
                }
                action={
                  meta.total && activeFilterCount > 0 ? (
                    <Button onClick={clearFilters}>Clear filters</Button>
                  ) : (
                    <div className="ep-empty-actions">
                      <div className="ep-curl-snippet">
                        <code>{`curl -X POST ${receiver} -H "Content-Type: application/json" -d '{"test":true}'`}</code>
                        <CopyText
                          value={`curl -X POST ${receiver} -H "Content-Type: application/json" -d '{"test":true}'`}
                          label="Copy curl command"
                        >
                          Copy cURL
                        </CopyText>
                      </div>
                      <CopyText value={receiver} label="Copy webhook URL">Copy webhook URL</CopyText>
                    </div>
                  )
                }
              />
            ) : (
              <div className={`event-layout ${selected ? '' : 'single'}`}>
                <Panel className="event-list-card">
                  <div className="event-list-head">
                    <h2>Recent events</h2>
                    <span>{meta.total.toLocaleString()} total</span>
                  </div>
                  <div className="event-list-items">
                    {events.map((event) => {
                      const showSig = event.signatureStatus && event.signatureStatus !== 'not_configured';
                      const showVal = event.validationStatus && event.validationStatus !== 'not_configured';
                      const isCurrent = selected?.id === event.id;
                      return (
                        <div
                          className={`event-row ${isCurrent ? 'current' : ''} ${compareMode ? 'with-check' : ''}`}
                          key={event.id}
                        >
                          {compareMode && (
                            <label className="compare-check" title="Select for comparison">
                              <input
                                type="checkbox"
                                aria-label={`Select event ${shortId(event.id)} for comparison`}
                                checked={compareIds.includes(event.id)}
                                onChange={() =>
                                  setCompareIds((old) =>
                                    old.includes(event.id)
                                      ? old.filter((x) => x !== event.id)
                                      : old.length === 2
                                        ? [old[1], event.id]
                                        : [...old, event.id]
                                  )
                                }
                              />
                            </label>
                          )}
                          <button
                            type="button"
                            className="event-row-trigger"
                            onClick={() => openEvent(event.id)}
                          >
                            <MethodBadge method={event.method} />
                            <span className="event-row-body">
                              <span className="event-row-top">
                                <span
                                  className="event-row-path"
                                  title={event.path || `/hooks/${endpoint.slug}`}
                                >
                                  {event.path || `/hooks/${endpoint.slug}`}
                                </span>
                                <span className="event-row-time" title={time(event.receivedAt)}>
                                  {shortTime(event.receivedAt)}
                                </span>
                              </span>
                              <span className="event-row-bottom">
                                <span className="event-row-meta">
                                  <span className="mono event-row-id">evt_{shortId(event.id)}</span> · {event.contentType || 'Unknown type'} · {event.bodySizeBytes} B
                                  <span className="event-row-time-inline"> · {shortTime(event.receivedAt).toLowerCase()}</span>
                                </span>
                                {(showSig || showVal) && (
                                  <span className="event-row-badges">
                                    {showSig && (
                                      <Badge tone={statusTone(event.signatureStatus)}>
                                        Sig: {formatStatus(event.signatureStatus)}
                                      </Badge>
                                    )}
                                    {showVal && (
                                      <Badge tone={statusTone(event.validationStatus)}>
                                        Body: {formatStatus(event.validationStatus)}
                                      </Badge>
                                    )}
                                  </span>
                                )}
                              </span>
                            </span>
                          </button>
                          <ArrowRight size={14} className="event-row-arrow" aria-hidden="true" />
                        </div>
                      );
                    })}
                  </div>
                </Panel>

                {selected && (
                  <EventInspector
                    endpoint={endpoint}
                    event={selected}
                    timeline={timeline}
                    deliveries={eventDeliveries}
                    onClose={() => setSelected(null)}
                    onReplay={() => {
                      setReplayTarget(selected);
                      setReplayUrl(endpoint.destinationUrl || '');
                    }}
                    onDelivery={async (deliveryId) => {
                      try {
                        const r = await api.delivery(deliveryId);
                        setDeliveryDetail(r.data.delivery);
                      } catch (e) {
                        toast.error(e.message);
                      }
                    }}
                  />
                )}
              </div>
            )}

            <Pagination page={meta.page} pages={meta.totalPages} onPage={loadEvents} />
          </section>
        )}

        {tab === 'deliveries' && (
          <section className="stream-section">
            {deliveriesError && (
              <div className="tab-error-banner">
                <ErrorBlock error={deliveriesError} />
                <Button size="small" onClick={() => loadDeliveries()}>
                  Retry
                </Button>
              </div>
            )}

            <Panel className="overflow-visible">
              <PanelHeader
                title="Delivery attempts"
                description="Outbound replay deliveries and retry history"
                right={
                  <div className="delivery-top-actions">
                    <Select
                      className="delivery-select"
                      ariaLabel="Filter deliveries by status"
                      value={deliveryStatus}
                      onChange={setDeliveryStatus}
                      options={[
                        { value: '', label: 'All statuses' },
                        { value: 'queued', label: 'Queued' },
                        { value: 'in_progress', label: 'In progress' },
                        { value: 'succeeded', label: 'Succeeded' },
                        { value: 'failed', label: 'Failed' },
                      ]}
                    />
                    <Button
                      kind="secondary"
                      size="small"
                      onClick={() => {
                        setBatchUrl(endpoint.destinationUrl || '');
                        setBatchOpen(true);
                      }}
                    >
                      <RotateCcw size={13} aria-hidden="true" />
                      Replay failed
                    </Button>
                  </div>
                }
              />

              {deliveries.length === 0 && !busy && !deliveriesError ? (
                <div className="panel-pad panel-pad-empty">
                  <Empty
                    icon={RotateCcw}
                    title="No delivery attempts yet"
                    text="Open a captured event in the Event stream and replay it to see delivery results here."
                    action={
                      <Button size="small" onClick={() => setTab('events')}>
                        View event stream
                      </Button>
                    }
                  />
                </div>
              ) : (
                <div className="table-scroll">
                  <table className="data-table delivery-table">
                    <colgroup>
                      <col style={{ width: '13%' }} />
                      <col style={{ width: '14%' }} />
                      <col style={{ width: '31%' }} />
                      <col style={{ width: '9%' }} />
                      <col style={{ width: '10%' }} />
                      <col style={{ width: '15%' }} />
                      <col style={{ width: '8%' }} />
                    </colgroup>
                    <thead>
                      <tr>
                        <th>Status</th>
                        <th>Event</th>
                        <th>Target</th>
                        <th>HTTP</th>
                        <th>Attempts</th>
                        <th>Queued</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {deliveries.map((d) => (
                        <tr key={d.id}>
                          <td>
                            <Badge tone={statusTone(d.status)}>{formatStatus(d.status)}</Badge>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="table-link"
                              onClick={() => {
                                setTab('events');
                                openEvent(d.eventId);
                              }}
                            >
                              evt_{shortId(d.eventId)}
                            </button>
                          </td>
                          <td className="url-cell" title={d.targetUrl}>
                            {d.targetUrl}
                          </td>
                          <td className="mono">{d.lastStatusCode || '—'}</td>
                          <td className="mono">
                            {d.attemptCount}/{d.maxAttempts}
                          </td>
                          <td>{time(d.createdAt)}</td>
                          <td className="align-right">
                            <Button
                              size="small"
                              onClick={async () => {
                                try {
                                  const r = await api.delivery(d.id);
                                  setDeliveryDetail(r.data.delivery);
                                } catch (e) {
                                  toast.error(e.message);
                                }
                              }}
                            >
                              Details
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            <Pagination
              page={deliveryMeta.page}
              pages={deliveryMeta.totalPages}
              onPage={loadDeliveries}
            />
          </section>
        )}

        {tab === 'settings' && (
          <section className="config-layout">
            <Panel>
              <PanelHeader
                title="Endpoint settings"
                description="Receiver identifier, replay destination, signature verification, and retention"
                right={
                  <div className="section-title-actions">
                    <Button size="small" onClick={() => setRotateOpen(true)}>
                      <KeyRound size={13} aria-hidden="true" />
                      Rotate secret
                    </Button>
                    <Button size="small" kind="primary" onClick={() => setEditOpen(true)}>
                      <Settings2 size={13} aria-hidden="true" />
                      Edit settings
                    </Button>
                  </div>
                }
              />

              <div style={{ padding: '0 20px 18px' }}>
                <div className="config-grid">
                <div>
                  <span>Slug</span>
                  <code>{endpoint.slug}</code>
                </div>
                <div>
                  <span>Default replay destination</span>
                  <code>{endpoint.destinationUrl || 'Not configured'}</code>
                </div>
                <div>
                  <span>Signature verification</span>
                  <b>
                    {endpoint.signatureConfig?.enabled
                      ? `Enabled · ${endpoint.signatureConfig.headerName}`
                      : 'Disabled'}
                  </b>
                </div>
                <div>
                  <span>Signing secret hint</span>
                  <code className="mono">{endpoint.signatureConfig?.secretHint || '—'}</code>
                </div>
                <div>
                  <span>Retention</span>
                  <b>{endpoint.retentionDays} days</b>
                </div>
                <div>
                  <span>Validation rules</span>
                  <b>{endpoint.validationRules?.length || 0} configured</b>
                </div>
              </div>

                {endpoint.validationRules?.length > 0 && (
                  <div className="rule-summary">
                    <div className="rule-summary-title">Active payload rules</div>
                    {endpoint.validationRules.map((r) => (
                      <div className="rule-summary-item" key={`${r.field}-${r.type}-${r.required ? 'req' : 'opt'}`}>
                        <code>{r.field}</code>
                        <Badge>{r.type}</Badge>
                        <span>{r.required ? 'required' : 'optional'}</span>
                        {r.enum && <small>allowed: {r.enum.join(', ')}</small>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Panel>

            <div className="config-card split-actions destructive-card">
              <div>
                <div className="eyebrow">Danger zone</div>
                <h3>Delete this endpoint</h3>
                <p>
                  The receiver URL stops accepting requests immediately. Existing events and
                  delivery records are cleaned up asynchronously.
                </p>
              </div>
              <Button kind="danger" onClick={() => setDeleteOpen(true)}>
                <Trash2 size={14} aria-hidden="true" />
                Delete endpoint
              </Button>
            </div>
          </section>
        )}
      </div>

      <EndpointForm
        open={editOpen}
        initial={endpoint}
        busy={busy}
        onClose={() => setEditOpen(false)}
        onSave={saveEndpoint}
      />

      <ConfirmModal
        open={rotateOpen}
        title="Rotate signing secret?"
        description="Your current signing secret will stop validating incoming requests immediately. Update your provider with the new secret right after rotating."
        confirmLabel="Rotate secret"
        confirmKind="primary"
        busy={busy}
        onConfirm={confirmRotate}
        onClose={() => setRotateOpen(false)}
      >
        <p className="form-note">The newly generated secret will only be shown once.</p>
      </ConfirmModal>

      <Modal
        open={Boolean(replayTarget)}
        onClose={() => setReplayTarget(null)}
        title="Replay this event"
        description="HookLab sends the saved raw request body to your destination after checking it for unsafe network targets."
        footer={
          <>
            <Button onClick={() => setReplayTarget(null)}>Cancel</Button>
            <Button kind="primary" onClick={replay}>
              <RotateCcw size={14} />
              Queue replay
            </Button>
          </>
        }
      >
        <div className="form-stack">
          <Field label="Destination URL">
            <input
              type="url"
              value={replayUrl}
              onChange={(e) => setReplayUrl(e.target.value)}
              placeholder="https://your-app.dev/webhooks"
            />
          </Field>
          <p className="form-note">
            Leave blank to use the endpoint’s default replay destination. Each queued replay is
            retried up to three times.
          </p>
        </div>
      </Modal>

      <Modal
        open={batchOpen}
        onClose={() => setBatchOpen(false)}
        title="Replay failed events"
        description="Queue up to 25 distinct failed events for delivery. Each replay gets its own retry history."
        footer={
          <>
            <Button onClick={() => setBatchOpen(false)}>Cancel</Button>
            <Button kind="primary" onClick={batchReplay}>
              <RotateCcw size={14} />
              Queue failed events
            </Button>
          </>
        }
      >
        <div className="form-stack">
          <Field label="Destination URL">
            <input
              type="url"
              value={batchUrl}
              onChange={(e) => setBatchUrl(e.target.value)}
              placeholder="https://your-app.dev/webhooks"
            />
          </Field>
          <p className="form-note">
            Leave blank to use the endpoint default destination. The API validates the URL before
            queueing.
          </p>
        </div>
      </Modal>

      <ConfirmModal
        open={deleteOpen}
        title={`Delete “${endpoint.name}”?`}
        description="The webhook URL will stop accepting requests immediately. Existing event and delivery history is removed in the background."
        confirmLabel="Delete endpoint"
        cancelLabel="Keep endpoint"
        confirmKind="danger"
        busy={busy}
        onConfirm={remove}
        onClose={() => setDeleteOpen(false)}
      >
        <p className="form-note">This action cannot be undone.</p>
      </ConfirmModal>

      <Modal
        open={Boolean(deliveryDetail)}
        onClose={() => setDeliveryDetail(null)}
        title="Delivery details"
        description={deliveryDetail?.targetUrl}
        width="wide"
        footer={<Button onClick={() => setDeliveryDetail(null)}>Close</Button>}
      >
        {deliveryDetail && (
          <div className="delivery-detail">
            <div className="detail-stat-row">
              <div>
                <span>Status</span>
                <Badge tone={statusTone(deliveryDetail.status)}>{deliveryDetail.status}</Badge>
              </div>
              <div>
                <span>Attempt count</span>
                <b>
                  {deliveryDetail.attemptCount} / {deliveryDetail.maxAttempts}
                </b>
              </div>
              <div>
                <span>Idempotency key</span>
                <code>{deliveryDetail.idempotencyKey}</code>
              </div>
            </div>

            <h3>Attempt history</h3>
            {deliveryDetail.attempts?.length ? (
              deliveryDetail.attempts.map((attempt) => (
                <article className="attempt-card" key={attempt.attemptNumber}>
                  <header>
                    <b>Attempt {attempt.attemptNumber}</b>
                    <span>{time(attempt.attemptedAt)}</span>
                    <Badge
                      tone={
                        attempt.responseStatus >= 200 && attempt.responseStatus < 300
                          ? 'good'
                          : attempt.errorMessage
                            ? 'bad'
                            : 'warn'
                      }
                    >
                      {attempt.responseStatus || attempt.errorMessage || 'No response'}
                    </Badge>
                  </header>
                  {attempt.durationMs != null && <p>Duration: {attempt.durationMs} ms</p>}
                  {attempt.errorMessage && <pre className="error-pre">{attempt.errorMessage}</pre>}
                  {attempt.responseBodySnippet && (
                    <details>
                      <summary>Response body</summary>
                      <pre>{attempt.responseBodySnippet}</pre>
                    </details>
                  )}
                </article>
              ))
            ) : (
              <div className="inline-empty">
                No attempts have been recorded yet. This delivery may still be queued.
              </div>
            )}
          </div>
        )}
      </Modal>
    </Shell>
  );
}

function EventInspector({ endpoint, event, timeline, deliveries, onClose, onReplay, onDelivery }) {
  const [pane, setPane] = useState('payload');

  return (
    <aside className="inspector" aria-label="Event details">
      <header className="inspector-head">
        <div className="inspector-head-copy">
          <h2>
            <MethodBadge method={event.method} />
            <span title={event.path || `/hooks/${endpoint.slug}`}>
              {event.path || `/hooks/${endpoint.slug}`}
            </span>
          </h2>
          <p>
            {time(event.receivedAt)} · {event.bodySizeBytes} B ·{' '}
            {event.sourceIp || 'source unavailable'}
          </p>
        </div>
        <IconButton label="Close event details" onClick={onClose}>
          <X size={17} />
        </IconButton>
      </header>

      <div className="inspector-status">
        <LabelValue label="Response">
          <Badge tone={event.responseStatus >= 200 && event.responseStatus < 300 ? 'good' : 'bad'}>
            {event.responseStatus}
          </Badge>
        </LabelValue>
        <LabelValue label="Signature">
          <Badge tone={statusTone(event.signatureStatus)}>{formatStatus(event.signatureStatus)}</Badge>
        </LabelValue>
        <LabelValue label="Payload">
          <Badge tone={statusTone(event.validationStatus)}>{formatStatus(event.validationStatus)}</Badge>
        </LabelValue>
      </div>

      <div className="inspector-actions">
        <Button kind="primary" size="small" onClick={onReplay}>
          <RotateCcw size={13} aria-hidden="true" />
          Replay event
        </Button>
        <CopyText value={event.rawBody || ''} label="Copy raw request body">Copy raw body</CopyText>
        <CopyText value={event.id} label="Copy event ID">{`evt_${shortId(event.id)}`}</CopyText>
      </div>

      <div className="inspector-tabs" role="tablist" aria-label="Event details sections">
        {[
          { id: 'payload', label: 'Payload' },
          { id: 'headers', label: 'Headers' },
          { id: 'query', label: 'Query' },
          { id: 'timeline', label: 'Timeline' },
          { id: 'deliveries', label: `Deliveries${deliveries.length ? ` (${deliveries.length})` : ''}` },
        ].map((item) => (
          <button
            type="button"
            role="tab"
            aria-selected={pane === item.id}
            key={item.id}
            className={pane === item.id ? 'selected' : ''}
            onClick={() => setPane(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="inspector-content">
        {pane === 'payload' && (
          <>
            <div className="body-kind">
              {event.parsedBody ? 'Parsed JSON payload' : 'Raw request body'}
            </div>
            <JsonBlock value={event.parsedBody ?? event.rawBody} />

            {event.validationErrors?.length > 0 && (
              <div className="validation-errors">
                <strong>
                  <CircleAlert size={14} aria-hidden="true" />
                  Validation errors
                </strong>
                {event.validationErrors.map((x, i) => (
                  <div key={i}>
                    <code>{x.field}</code> — {x.message}
                  </div>
                ))}
              </div>
            )}

            <div className="request-meta">
              <LabelValue label="Content type">{event.contentType || '—'}</LabelValue>
              <LabelValue label="Request path">
                <code className="mono">{event.path || `/hooks/${endpoint.slug}`}</code>
              </LabelValue>
              <LabelValue label="First inspected">
                {event.firstInspectedAt ? time(event.firstInspectedAt) : 'First time viewing'}
              </LabelValue>
            </div>
          </>
        )}

        {pane === 'headers' && <JsonBlock value={event.headers} />}
        {pane === 'query' && <JsonBlock value={event.query} />}

        {pane === 'timeline' && (
          <div className="timeline-list">
            {timeline.map((x) => (
              <div className="timeline-item" key={x.id}>
                <i className={`timeline-dot ${x.type.includes('failed') ? 'bad' : 'good'}`} />
                <div>
                  <b>{x.message}</b>
                  <small>
                    {x.type} · {time(x.occurredAt)}
                  </small>
                  {x.metadata && (
                    <details>
                      <summary>Metadata</summary>
                      <JsonBlock value={x.metadata} />
                    </details>
                  )}
                </div>
              </div>
            ))}
            {timeline.length === 0 && <div className="inline-empty">No timeline entries yet.</div>}
          </div>
        )}

        {pane === 'deliveries' && (
          <div className="inspector-deliveries-pane">
            {deliveries.length ? (
              deliveries.map((d) => (
                <button
                  type="button"
                  key={d.id}
                  className="inspector-delivery"
                  onClick={() => onDelivery(d.id)}
                >
                  <Badge tone={statusTone(d.status)}>{formatStatus(d.status)}</Badge>
                  <span>{d.targetUrl}</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              ))
            ) : (
              <div className="inline-empty">No replay deliveries recorded for this event yet.</div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
