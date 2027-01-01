import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CircleAlert,
  GitCompare,
  KeyRound,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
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
  Tabs,
  relative,
  shortId,
  statusTone,
  time,
} from '../components/ui.jsx';
import { EndpointForm } from '../components/endpoint-form.jsx';
import { Shell } from '../components/shell.jsx';

const METHODS = ['', 'POST', 'GET', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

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
            {socketState === 'live'
              ? 'Stream live'
              : socketState === 'connecting'
                ? 'Stream connecting'
                : 'Stream offline'}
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
            onClick={() =>
              tab === 'events' ? loadEvents() : tab === 'deliveries' ? loadDeliveries() : loadEndpoint()
            }
          >
            <RefreshCw size={14} />
            Refresh
          </Button>
        </>
      }
    >
      <div className="page-wrap endpoint-page">
        <div className="ep-detail-bar">
          <div className="ep-detail-bar-left">
            <Link to="/dashboard" className="button ghost small" style={{ paddingLeft: 4, paddingRight: 6 }}>
              <ArrowLeft size={14} />
              Endpoints
            </Link>
            <span className={`ep-status ${endpoint.isEnabled ? 'on' : 'off'}`} aria-hidden="true" />
            <h1>{endpoint.name}</h1>
            <Badge tone={endpoint.isEnabled ? 'good' : 'neutral'}>
              {endpoint.isEnabled ? 'Enabled' : 'Paused'}
            </Badge>
            <span className="ep-detail-slug">
              <code title={receiver}>/hooks/{endpoint.slug}</code>
              <CopyText value={receiver}>Copy URL</CopyText>
            </span>
          </div>

          <div className="ep-detail-bar-right">
            <span className="ep-detail-meta">
              {(endpoint.eventCount || 0).toLocaleString()} events ·{' '}
              {endpoint.signatureConfig?.enabled ? 'HMAC' : 'No sig'} · {endpoint.retentionDays}d
            </span>
            <Button
              size="small"
              onClick={async () => {
                try {
                  const r = await api.toggleEndpoint(id, !endpoint.isEnabled);
                  setEndpoint(r.data.endpoint);
                  toast.success(endpoint.isEnabled ? 'Endpoint paused.' : 'Endpoint enabled.');
                } catch (e) {
                  toast.error(e.message);
                }
              }}
            >
              {endpoint.isEnabled ? (
                <>
                  <Pause size={13} />
                  Pause
                </>
              ) : (
                <>
                  <Play size={13} />
                  Enable
                </>
              )}
            </Button>
          </div>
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
            <CopyText value={secret}>Copy secret</CopyText>
            <button className="dismiss" onClick={() => setSecret('')} aria-label="Dismiss">
              ×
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
            <div className="filter-panel">
              <div className="filter-row">
                <SearchInput
                  value={filter.search}
                  onChange={(search) => setFilter((f) => ({ ...f, search }))}
                  placeholder="Search paths or raw body…"
                  label="Search events"
                />
                <Select
                  className="filter-select"
                  ariaLabel="HTTP method"
                  value={filter.method}
                  onChange={(method) => setFilter((f) => ({ ...f, method }))}
                  options={METHODS.map((m) => ({ value: m, label: m || 'All methods' }))}
                />
                <Select
                  className="filter-select"
                  ariaLabel="Signature result"
                  value={filter.signatureStatus}
                  onChange={(signatureStatus) => setFilter((f) => ({ ...f, signatureStatus }))}
                  options={['', 'valid', 'invalid', 'missing', 'not_configured'].map((m) => ({
                    value: m,
                    label: m ? `Signature · ${m}` : 'All signatures',
                  }))}
                />
                <Select
                  className="filter-select"
                  ariaLabel="Validation result"
                  value={filter.validationStatus}
                  onChange={(validationStatus) => setFilter((f) => ({ ...f, validationStatus }))}
                  options={['', 'valid', 'invalid', 'skipped_non_json', 'not_configured'].map((m) => ({
                    value: m,
                    label: m ? `Payload · ${m}` : 'All payload checks',
                  }))}
                />
              </div>

              <div className="filter-row filter-secondary">
                <div className="date-filter">
                  <CalendarDays size={15} />
                  <label>
                    From{' '}
                    <input
                      type="date"
                      value={filter.from}
                      onChange={(e) => setFilter((f) => ({ ...f, from: e.target.value }))}
                    />
                  </label>
                  <label>
                    To{' '}
                    <input
                      type="date"
                      value={filter.to}
                      onChange={(e) => setFilter((f) => ({ ...f, to: e.target.value }))}
                    />
                  </label>
                </div>

                <div className="compare-actions">
                  <span className="compare-hint">
                    {compareIds.length < 2
                      ? compareIds.length === 0
                        ? 'Select 2 events to compare'
                        : '1/2 selected · pick 1 more'
                      : '2/2 selected'}
                  </span>
                  <Button
                    size="small"
                    disabled={compareIds.length !== 2}
                    title={compareIds.length !== 2 ? 'Select 2 events to compare' : 'Compare selected events'}
                    onClick={doCompare}
                  >
                    <GitCompare size={14} />
                    Compare events
                  </Button>
                </div>
              </div>
            </div>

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
                <Spinner label="Opening event inspector…" />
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
                title="No matching requests"
                text={
                  meta.total
                    ? 'Adjust your filters to view more captured events.'
                    : 'Send a webhook request to this endpoint and it will appear here in real time.'
                }
              />
            ) : (
              <div className={`event-layout ${selected ? '' : 'single'}`}>
                <div className="event-list">
                  {events.map((event) => (
                    <div
                      className={`event-row ${selected?.id === event.id ? 'current' : ''}`}
                      key={event.id}
                    >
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
                            <span className="event-row-time">{time(event.receivedAt)}</span>
                          </span>
                          <span className="event-row-bottom">
                            <span className="event-row-meta">
                              {event.contentType || 'Unknown type'} · {event.bodySizeBytes} B
                            </span>
                            <span className="event-row-badges">
                              <Badge tone={statusTone(event.signatureStatus)}>
                                <span className="check-pill-label">Sig:</span>
                                {event.signatureStatus === 'not_configured'
                                  ? 'off'
                                  : event.signatureStatus}
                              </Badge>
                              <Badge tone={statusTone(event.validationStatus)}>
                                <span className="check-pill-label">Body:</span>
                                {event.validationStatus === 'not_configured'
                                  ? 'off'
                                  : event.validationStatus === 'skipped_non_json'
                                    ? 'skipped'
                                    : event.validationStatus}
                              </Badge>
                            </span>
                          </span>
                        </span>
                      </button>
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
                      <ArrowRight size={14} className="event-row-arrow" aria-hidden="true" />
                    </div>
                  ))}
                </div>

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
                      <RotateCcw size={13} />
                      Replay failed · up to 25
                    </Button>
                  </div>
                }
              />

              <div className="table-scroll">
                <table className="data-table delivery-table">
                  <colgroup>
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '14%' }} />
                    <col style={{ width: '32%' }} />
                    <col style={{ width: '9%' }} />
                    <col style={{ width: '10%' }} />
                    <col style={{ width: '15%' }} />
                    <col style={{ width: '8%' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>STATUS</th>
                      <th>EVENT</th>
                      <th>TARGET</th>
                      <th>HTTP</th>
                      <th>ATTEMPTS</th>
                      <th>QUEUED</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {deliveries.map((d) => (
                      <tr key={d.id}>
                        <td>
                          <Badge tone={statusTone(d.status)}>{d.status}</Badge>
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
              {deliveries.length === 0 && !busy && !deliveriesError && (
                <div className="table-empty">
                  No delivery attempts yet. Open a captured event and replay it to start a delivery.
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
                right={
                  <div className="section-title-actions">
                    <Button size="small" onClick={() => setRotateOpen(true)}>
                      <KeyRound size={13} />
                      Rotate secret
                    </Button>
                    <Button size="small" kind="primary" onClick={() => setEditOpen(true)}>
                      <Settings2 size={13} />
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
                <div className="eyebrow">DANGER ZONE</div>
                <h3>Delete this endpoint</h3>
                <p>
                  The receiver URL stops accepting requests immediately. Existing events and
                  delivery records are cleaned up asynchronously.
                </p>
              </div>
              <Button kind="danger" onClick={() => setDeleteOpen(true)}>
                <Trash2 size={14} />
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
    <aside className="inspector" aria-label="Event inspector">
      <header className="inspector-head">
        <div>
          <div className="eyebrow">EVENT INSPECTOR</div>
          <h2>
            <MethodBadge method={event.method} />
            <span>{event.path || `/hooks/${endpoint.slug}`}</span>
          </h2>
          <p>
            {time(event.receivedAt)} · {event.bodySizeBytes} bytes ·{' '}
            {event.sourceIp || 'source unavailable'}
          </p>
        </div>
        <IconButton label="Close event inspector" onClick={onClose}>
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
          <Badge tone={statusTone(event.signatureStatus)}>{event.signatureStatus}</Badge>
        </LabelValue>
        <LabelValue label="Payload">
          <Badge tone={statusTone(event.validationStatus)}>{event.validationStatus}</Badge>
        </LabelValue>
      </div>

      <div className="inspector-actions">
        <Button kind="primary" size="small" onClick={onReplay}>
          <RotateCcw size={13} />
          Replay event
        </Button>
        <CopyText value={event.rawBody || ''}>Copy raw body</CopyText>
      </div>

      <div className="inspector-tabs" role="tablist">
        {['payload', 'headers', 'query', 'timeline'].map((x) => (
          <button
            type="button"
            role="tab"
            aria-selected={pane === x}
            key={x}
            className={pane === x ? 'selected' : ''}
            onClick={() => setPane(x)}
          >
            {x}
          </button>
        ))}
      </div>

      <div className="inspector-content">
        {pane === 'payload' && (
          <>
            <div className="body-kind">
              {event.parsedBody ? 'PARSED JSON PAYLOAD' : 'RAW REQUEST BODY'}
            </div>
            <JsonBlock value={event.parsedBody ?? event.rawBody} />

            {event.validationErrors?.length > 0 && (
              <div className="validation-errors">
                <strong>
                  <CircleAlert size={14} />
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
                {event.path || `/hooks/${endpoint.slug}`}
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
            {timeline.length === 0 && <div className="inline-empty">No timeline entries.</div>}
          </div>
        )}

        <div className="inspector-deliveries">
          <h3>
            Deliveries <span>{deliveries.length}</span>
          </h3>
          {deliveries.length ? (
            deliveries.map((d) => (
              <button
                type="button"
                key={d.id}
                className="inspector-delivery"
                onClick={() => onDelivery(d.id)}
              >
                <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                <span>{d.targetUrl}</span>
                <ArrowRight size={13} />
              </button>
            ))
          ) : (
            <p>No replay deliveries recorded for this event yet.</p>
          )}
        </div>
      </div>
    </aside>
  );
}
