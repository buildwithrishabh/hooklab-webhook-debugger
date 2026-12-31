import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  GitCompare,
  KeyRound,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { api, isRequestAborted } from '../lib/api.js';
import { connectSocket } from '../lib/socket.js';
import {
  buildCurlSnippet,
  formatBytes,
  formatDateTime,
  formatDuration,
  formatRelativeTime,
  shortId,
} from '../lib/format.js';
import { useToast } from '../context/ToastContext.jsx';
import { AppShell } from '../components/layout/AppShell.jsx';
import {
  DeliveryStatusBadge,
  LiveIndicator,
  MethodBadge,
  SignatureBadge,
  ValidationBadge,
} from '../components/ui/Badges.jsx';
import { Button } from '../components/ui/Button.jsx';
import { CopyButton } from '../components/ui/CopyButton.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { EventStreamSkeleton } from '../components/ui/Skeleton.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { EndpointModal } from '../components/endpoints/EndpointModal.jsx';
import { SecretOnceBanner } from '../components/endpoints/SecretOnceBanner.jsx';
import { EventDetailPanel } from '../components/events/EventDetailPanel.jsx';
import { CompareModal } from '../components/events/CompareModal.jsx';
import { ReplayModal } from '../components/events/ReplayModal.jsx';

const METHODS = ['', 'POST', 'GET', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const SIG_STATUSES = ['', 'valid', 'invalid', 'missing', 'not_configured'];
const VAL_STATUSES = ['', 'valid', 'invalid', 'skipped_non_json', 'not_configured'];
const DELIVERY_STATUSES = ['', 'queued', 'in_progress', 'succeeded', 'failed'];

function getEventTypeFromPayload(event) {
  const body = event?.parsedBody;
  if (!body || typeof body !== 'object') return null;
  if (typeof body.type === 'string' && body.type.trim()) return body.type.trim();
  if (typeof body.event === 'string' && body.event.trim()) return body.event.trim();
  return null;
}

export function EndpointDetailPage() {
  const { endpointId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const searchInputRef = useRef(null);
  const eventsAbortRef = useRef(null);
  const deliveriesAbortRef = useRef(null);
  const detailAbortRef = useRef(null);
  const latestDetailIdRef = useRef(null);

  const initialTab = searchParams.get('tab');
  const validTab =
    initialTab === 'deliveries' || initialTab === 'settings' ? initialTab : 'events';

  const [endpoint, setEndpoint] = useState(null);
  const [loadingEndpoint, setLoadingEndpoint] = useState(true);
  const [activeTab, setActiveTabState] = useState(validTab); // events | deliveries | settings
  const [socketState, setSocketState] = useState('connecting');
  const [recentEventIds, setRecentEventIds] = useState(() => new Set());

  const setActiveTab = useCallback(
    (tab) => {
      setActiveTabState(tab);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (tab === 'events') next.delete('tab');
          else next.set('tab', tab);
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // Events state
  const [events, setEvents] = useState([]);
  const [eventsMeta, setEventsMeta] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [eventsError, setEventsError] = useState(null);
  const [filters, setFilters] = useState({
    page: 1,
    method: '',
    signatureStatus: '',
    validationStatus: '',
    search: '',
  });
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [eventTimeline, setEventTimeline] = useState([]);
  const [eventDeliveries, setEventDeliveries] = useState([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Compare state
  const [compareIds, setCompareIds] = useState([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [compareDiff, setCompareDiff] = useState(null);
  const [loadingCompare, setLoadingCompare] = useState(false);

  // Replay modal
  const [replayEvent, setReplayEvent] = useState(null);
  const [replaying, setReplaying] = useState(false);

  // Deliveries tab
  const [deliveries, setDeliveries] = useState([]);
  const [deliveriesMeta, setDeliveriesMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [deliveryStatusFilter, setDeliveryStatusFilter] = useState('');
  const [loadingDeliveries, setLoadingDeliveries] = useState(false);
  const [batchReplaying, setBatchReplaying] = useState(false);

  // Settings & modals
  const [editOpen, setEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [secretBanner, setSecretBanner] = useState(null);
  const [rotatingSecret, setRotatingSecret] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Load endpoint
  const loadEndpoint = useCallback(async () => {
    setLoadingEndpoint(true);
    try {
      const res = await api.getEndpoint(endpointId);
      setEndpoint(res.data?.endpoint || null);
    } catch (err) {
      toast.error(err.message || 'Endpoint not found');
      navigate('/dashboard', { replace: true });
    } finally {
      setLoadingEndpoint(false);
    }
  }, [endpointId, navigate, toast]);

  useEffect(() => {
    loadEndpoint();
  }, [loadEndpoint]);

  // Debounce event search input by 250ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(filters.search.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [filters.search]);

  // Load events (cancellable via AbortController)
  const loadEvents = useCallback(
    async (quiet = false) => {
      eventsAbortRef.current?.abort();
      const controller = new AbortController();
      eventsAbortRef.current = controller;

      if (!quiet) setLoadingEvents(true);
      setEventsError(null);
      try {
        const res = await api.listEvents(
          endpointId,
          {
            page: filters.page,
            limit: 25,
            method: filters.method || undefined,
            signatureStatus: filters.signatureStatus || undefined,
            validationStatus: filters.validationStatus || undefined,
            search: debouncedSearch || undefined,
          },
          { signal: controller.signal }
        );
        if (controller.signal.aborted) return;
        setEvents(res.data || []);
        if (res.meta) setEventsMeta(res.meta);
      } catch (err) {
        if (isRequestAborted(err)) return;
        const msg = err.message || 'Failed to load events';
        setEventsError(msg);
        toast.error(msg);
      } finally {
        if (!controller.signal.aborted) {
          setLoadingEvents(false);
        }
      }
    },
    [endpointId, filters.page, filters.method, filters.signatureStatus, filters.validationStatus, debouncedSearch, toast]
  );

  useEffect(() => {
    loadEvents();
    return () => eventsAbortRef.current?.abort();
  }, [loadEvents]);

  // Load deliveries tab (cancellable via AbortController)
  const loadDeliveries = useCallback(
    async (page = 1) => {
      deliveriesAbortRef.current?.abort();
      const controller = new AbortController();
      deliveriesAbortRef.current = controller;

      setLoadingDeliveries(true);
      try {
        const res = await api.listEndpointDeliveries(
          endpointId,
          {
            page,
            limit: 20,
            status: deliveryStatusFilter || undefined,
          },
          { signal: controller.signal }
        );
        if (controller.signal.aborted) return;
        setDeliveries(res.data || []);
        if (res.meta) setDeliveriesMeta(res.meta);
      } catch (err) {
        if (isRequestAborted(err)) return;
        toast.error(err.message || 'Failed to load deliveries');
      } finally {
        if (!controller.signal.aborted) {
          setLoadingDeliveries(false);
        }
      }
    },
    [endpointId, deliveryStatusFilter, toast]
  );

  useEffect(() => {
    if (activeTab === 'deliveries') {
      loadDeliveries(1);
    }
    return () => deliveriesAbortRef.current?.abort();
  }, [activeTab, loadDeliveries]);

  // Select event & fetch details + timeline + deliveries (cancels stale requests on rapid j/k)
  const openEventDetail = useCallback(
    async (evId) => {
      detailAbortRef.current?.abort();
      const controller = new AbortController();
      detailAbortRef.current = controller;
      latestDetailIdRef.current = evId;

      setSelectedEventId(evId);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('event', evId);
          return next;
        },
        { replace: true }
      );
      setLoadingDetail(true);
      try {
        const [evRes, tlRes, delRes] = await Promise.all([
          api.getEvent(evId, { signal: controller.signal }),
          api.getEventTimeline(evId, { signal: controller.signal }),
          api.listEventDeliveries(evId, { signal: controller.signal }),
        ]);
        if (controller.signal.aborted || latestDetailIdRef.current !== evId) return;
        setSelectedEvent(evRes.data?.event || null);
        setEventTimeline(tlRes.data || []);
        setEventDeliveries(delRes.data || []);
      } catch (err) {
        if (isRequestAborted(err)) return;
        toast.error(err.message || 'Failed to load event details');
      } finally {
        if (!controller.signal.aborted && latestDetailIdRef.current === evId) {
          setLoadingDetail(false);
        }
      }
    },
    [toast, setSearchParams]
  );

  // Restore deep-linked ?event=<id> once on mount
  useEffect(() => {
    const deepEventId = searchParams.get('event');
    if (deepEventId && !selectedEventId) {
      openEventDetail(deepEventId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpointId]);

  // Auto-select the newest event on load when no event is currently selected
  useEffect(() => {
    if (activeTab !== 'events' || loadingEvents || events.length === 0) return;
    if (selectedEventId || searchParams.get('event')) return;
    openEventDetail(events[0].id);
  }, [activeTab, loadingEvents, events, selectedEventId, searchParams, openEventDetail]);

  useEffect(() => {
    return () => detailAbortRef.current?.abort();
  }, []);

  // Socket.IO realtime subscription
  useEffect(() => {
    if (!endpointId) return;
    const socket = connectSocket();
    if (!socket) {
      setSocketState('offline');
      return;
    }

    const joinRoom = () => {
      setSocketState('connecting');
      socket.emit('endpoint:join', { endpointId }, (ack) => {
        setSocketState(ack?.ok ? 'live' : 'offline');
      });
    };

    const onConnect = () => joinRoom();
    const onDisconnect = () => setSocketState('offline');
    const onConnectError = () => setSocketState('offline');

    const onWebhookReceived = (summary) => {
      setEndpoint((prev) =>
        prev
          ? {
              ...prev,
              eventCount: (prev.eventCount || 0) + 1,
              lastEventAt: summary.receivedAt || new Date().toISOString(),
            }
          : prev
      );
      setEvents((prev) => {
        if (prev.some((e) => e.id === summary.id)) return prev;
        return [summary, ...prev].slice(0, 50);
      });
      setRecentEventIds((prev) => {
        const next = new Set(prev);
        next.add(summary.id);
        return next;
      });
      setTimeout(() => {
        setRecentEventIds((prev) => {
          if (!prev.has(summary.id)) return prev;
          const next = new Set(prev);
          next.delete(summary.id);
          return next;
        });
      }, 1500);
      setEventsMeta((prev) => ({ ...prev, total: (prev.total || 0) + 1 }));
    };

    const onDeliveryUpdated = (summary) => {
      setDeliveries((prev) =>
        prev.map((d) =>
          d.id === summary.deliveryId ? { ...d, ...summary, id: summary.deliveryId } : d
        )
      );
      setEventDeliveries((prev) =>
        prev.map((d) =>
          d.id === summary.deliveryId ? { ...d, ...summary, id: summary.deliveryId } : d
        )
      );
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('webhook:received', onWebhookReceived);
    socket.on('delivery:updated', onDeliveryUpdated);

    if (socket.connected) joinRoom();

    return () => {
      socket.emit('endpoint:leave', { endpointId });
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('webhook:received', onWebhookReceived);
      socket.off('delivery:updated', onDeliveryUpdated);
    };
  }, [endpointId]);

  // Manual reconnect using existing Socket.IO connection logic
  const handleReconnect = useCallback(() => {
    setSocketState('connecting');
    const socket = connectSocket();
    if (!socket) {
      setSocketState('offline');
      toast.error('Unable to reconnect — please sign in again.');
      return;
    }
    if (socket.connected) {
      socket.emit('endpoint:join', { endpointId }, (ack) => {
        setSocketState(ack?.ok ? 'live' : 'offline');
      });
    } else {
      socket.connect();
    }
  }, [endpointId, toast]);

  // Keyboard shortcuts: j/k navigate events, / focus search, R replay selected event
  useEffect(() => {
    function onKeyDown(e) {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (activeTab !== 'events') return;

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if ((e.key === 'r' || e.key === 'R') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (selectedEvent) {
          e.preventDefault();
          setReplayEvent(selectedEvent);
        }
      } else if (e.key === 'j' || e.key === 'k') {
        if (events.length === 0) return;
        const idx = events.findIndex((ev) => ev.id === selectedEventId);
        const nextIdx =
          e.key === 'j'
            ? Math.min(events.length - 1, idx + 1)
            : Math.max(0, idx <= 0 ? 0 : idx - 1);
        if (events[nextIdx]) openEventDetail(events[nextIdx].id);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, events, selectedEventId, selectedEvent, openEventDetail]);

  // Compare toggle
  function toggleCompareId(e, evId) {
    e.stopPropagation();
    setCompareIds((prev) => {
      if (prev.includes(evId)) return prev.filter((id) => id !== evId);
      if (prev.length >= 2) return [prev[1], evId];
      return [...prev, evId];
    });
  }

  async function runCompare() {
    if (compareIds.length !== 2) return;
    setCompareModalOpen(true);
    setLoadingCompare(true);
    setCompareDiff(null);
    try {
      const res = await api.compareEvents(endpointId, compareIds[0], compareIds[1]);
      setCompareDiff(res.data);
    } catch (err) {
      toast.error(err.message || 'Failed to compare events');
      setCompareModalOpen(false);
    } finally {
      setLoadingCompare(false);
    }
  }

  // Replay single event
  async function handleReplayConfirm({ targetUrl, idempotencyKey }) {
    if (!replayEvent) return;
    setReplaying(true);
    try {
      const res = await api.replayEvent(replayEvent.id, { targetUrl }, idempotencyKey);
      toast.success(`Replay queued (#${shortId(res.data?.deliveryId, 8)})`);
      setReplayEvent(null);
      if (selectedEventId === replayEvent.id) {
        const [tlRes, delRes] = await Promise.all([
          api.getEventTimeline(replayEvent.id),
          api.listEventDeliveries(replayEvent.id),
        ]);
        setEventTimeline(tlRes.data || []);
        setEventDeliveries(delRes.data || []);
      }
      if (activeTab === 'deliveries') loadDeliveries(1);
    } catch (err) {
      toast.error(err.message || 'Failed to queue replay');
    } finally {
      setReplaying(false);
    }
  }

  // Batch replay failed deliveries
  async function handleReplayFailed() {
    if (!endpoint?.destinationUrl) {
      toast.error('Configure a default destination URL in Settings before batch replaying.');
      setActiveTab('settings');
      return;
    }
    setBatchReplaying(true);
    try {
      const res = await api.replayFailed(endpointId, { limit: 25 });
      toast.success(`Queued ${res.data?.queuedCount ?? 0} failed event(s) for replay`);
      loadDeliveries(1);
    } catch (err) {
      toast.error(err.message || 'Failed to replay failed deliveries');
    } finally {
      setBatchReplaying(false);
    }
  }

  // Settings handlers
  async function handleToggleEndpoint() {
    if (!endpoint) return;
    try {
      const res = await api.toggleEndpoint(endpoint.id, !endpoint.isEnabled);
      setEndpoint(res.data?.endpoint);
      toast.success(`Endpoint ${res.data?.endpoint?.isEnabled ? 'enabled' : 'paused'}`);
    } catch (err) {
      toast.error(err.message || 'Failed to toggle endpoint');
    }
  }

  async function handleSaveEdit(payload) {
    setSavingEdit(true);
    try {
      const res = await api.updateEndpoint(endpoint.id, payload);
      setEndpoint(res.data?.endpoint);
      setEditOpen(false);
      toast.success('Endpoint settings updated');
    } catch (err) {
      toast.error(err.message || 'Failed to update endpoint');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleRotateSecret() {
    setRotatingSecret(true);
    try {
      const res = await api.rotateSecret(endpoint.id);
      setEndpoint(res.data?.endpoint);
      setSecretBanner({ secret: res.data?.secretOnce, endpointName: endpoint.name });
      toast.success('Signing secret rotated');
    } catch (err) {
      toast.error(err.message || 'Failed to rotate secret');
    } finally {
      setRotatingSecret(false);
    }
  }

  async function handleDeleteEndpoint() {
    setDeleting(true);
    try {
      await api.deleteEndpoint(endpoint.id);
      toast.success(`Deleted "${endpoint.name}"`);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      toast.error(err.message || 'Failed to delete endpoint');
      setDeleting(false);
    }
  }

  if (loadingEndpoint || !endpoint) {
    return (
      <AppShell breadcrumbs={<span>Loading endpoint…</span>}>
        <Spinner label="Loading endpoint workspace…" />
      </AppShell>
    );
  }

  const curlSnippet = buildCurlSnippet(endpoint.webhookUrl, {
    signatureHeader: endpoint.signatureConfig?.headerName,
    hasSignature: endpoint.signatureConfig?.enabled,
  });

  return (
    <AppShell
      breadcrumbs={
        <div className="flex items-center gap-2 truncate">
          <Link to="/dashboard" className="hover:text-white transition-colors shrink-0">
            Endpoints
          </Link>
          <span className="text-slate-600">/</span>
          <span className="text-white font-medium truncate">{endpoint.name}</span>
        </div>
      }
      topbarRight={
        <div className="flex items-center gap-2">
          <LiveIndicator state={socketState} />
          <Button variant="secondary" size="xs" onClick={handleToggleEndpoint}>
            {endpoint.isEnabled ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span className="hidden sm:inline">{endpoint.isEnabled ? 'Pause' : 'Enable'}</span>
          </Button>
          <Button
            variant="secondary"
            size="xs"
            onClick={() => (activeTab === 'deliveries' ? loadDeliveries(deliveriesMeta.page) : loadEvents(true))}
          >
            <RefreshCw className="w-3 h-3" />
          </Button>
        </div>
      }
    >
      <div className="px-4 lg:px-6 py-4 space-y-4 max-w-[1600px] mx-auto">
        {secretBanner && (
          <SecretOnceBanner
            secret={secretBanner.secret}
            endpointName={secretBanner.endpointName}
            onDismiss={() => setSecretBanner(null)}
          />
        )}

        {/* Endpoint URL Bar & Tabs */}
        <div className="rounded-xl border border-white/[0.08] bg-[#141417] px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="rounded border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-sky-300 shrink-0">
              ANY
            </span>
            <code className="font-mono text-xs text-zinc-200 truncate max-w-full sm:max-w-xl select-all">
              {endpoint.webhookUrl}
            </code>
            <CopyButton value={endpoint.webhookUrl} size="xs" label="Copy URL" successMessage="Webhook URL copied" />
            <CopyButton value={curlSnippet} size="xs" label="cURL" successMessage="Test cURL copied" />
          </div>

          <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#09090b] p-0.5 text-xs font-medium self-start lg:self-auto shrink-0">
            {[
              { id: 'events', label: `Events (${eventsMeta.total})` },
              { id: 'deliveries', label: 'Deliveries' },
              { id: 'settings', label: 'Settings' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-md px-3 py-1 transition-colors duration-150 whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-[#1c1c20] text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Disconnected live stream warning banner */}
        {activeTab === 'events' && socketState === 'offline' && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
          >
            <div className="flex items-center gap-2.5">
              <WifiOff className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              <span>
                <strong className="font-semibold text-amber-100">Live stream disconnected.</strong>{' '}
                New incoming webhook events may be missing until you reconnect or refresh.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button variant="secondary" size="xs" onClick={() => loadEvents(true)}>
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </Button>
              <Button variant="primary" size="xs" onClick={handleReconnect}>
                Reconnect
              </Button>
            </div>
          </div>
        )}

        {/* EVENTS TAB */}
        {activeTab === 'events' && (
          <div className="space-y-3">
            {/* Filter & Compare Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[12rem] max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={filters.search}
                  onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                  placeholder="Search body or path… (press /)"
                  aria-label="Search events"
                  className="w-full rounded-md border border-white/[0.1] bg-[#0f0f11] pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#eab308] focus:outline-none transition-colors"
                />
              </div>

              <select
                value={filters.method}
                onChange={(e) => setFilters((f) => ({ ...f, method: e.target.value, page: 1 }))}
                aria-label="Filter by HTTP method"
                className="ui-select"
              >
                {METHODS.map((m) => (
                  <option key={m || 'all'} value={m}>
                    {m || 'All methods'}
                  </option>
                ))}
              </select>

              <select
                value={filters.signatureStatus}
                onChange={(e) => setFilters((f) => ({ ...f, signatureStatus: e.target.value, page: 1 }))}
                aria-label="Filter by signature status"
                className="ui-select"
              >
                {SIG_STATUSES.map((s) => (
                  <option key={s || 'all'} value={s}>
                    {s ? `sig: ${s}` : 'All signatures'}
                  </option>
                ))}
              </select>

              <select
                value={filters.validationStatus}
                onChange={(e) => setFilters((f) => ({ ...f, validationStatus: e.target.value, page: 1 }))}
                aria-label="Filter by validation status"
                className="ui-select"
              >
                {VAL_STATUSES.map((s) => (
                  <option key={s || 'all'} value={s}>
                    {s ? `val: ${s}` : 'All validation'}
                  </option>
                ))}
              </select>

              {(filters.search || filters.method || filters.signatureStatus || filters.validationStatus) && (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() =>
                    setFilters({
                      page: 1,
                      method: '',
                      signatureStatus: '',
                      validationStatus: '',
                      search: '',
                    })
                  }
                >
                  <X className="w-3 h-3" />
                  Clear filters
                </Button>
              )}

              {compareIds.length > 0 && (
                <div className="flex items-center gap-1.5 ml-auto">
                  <Button
                    variant="secondary"
                    size="xs"
                    disabled={compareIds.length !== 2}
                    onClick={runCompare}
                  >
                    <GitCompare className="w-3.5 h-3.5 text-sky-400" />
                    Compare ({compareIds.length}/2)
                  </Button>
                  <button
                    type="button"
                    onClick={() => setCompareIds([])}
                    aria-label="Clear compare selection"
                    className="rounded p-1 text-slate-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Split Workbench — stretched to bottom of window with independent scrolling */}
            <div className="grid xl:grid-cols-12 gap-4 items-stretch">
              {/* Event Stream List */}
              <div className="xl:col-span-5 flex flex-col rounded-xl border border-white/[0.08] bg-[#141417] overflow-hidden xl:h-[calc(100vh-14.5rem)] xl:min-h-[28rem]">
                <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0f0f11] px-3.5 py-2.5 text-xs font-mono text-zinc-300 shrink-0">
                  <span>Incoming Stream</span>
                  <span className="tabular-nums text-zinc-300">{eventsMeta.total} total</span>
                </div>

                {loadingEvents ? (
                  <div className="flex-1 overflow-y-auto">
                    <EventStreamSkeleton count={7} />
                  </div>
                ) : eventsError ? (
                  <div className="flex-1 flex items-center justify-center p-6">
                    <EmptyState
                      icon={AlertTriangle}
                      title="Failed to load events"
                      description={eventsError}
                      action={
                        <Button variant="secondary" size="sm" onClick={() => loadEvents()}>
                          <RefreshCw className="w-3.5 h-3.5" />
                          Retry
                        </Button>
                      }
                    />
                  </div>
                ) : events.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center p-6">
                    <EmptyState
                      icon={Activity}
                      title="Waiting for webhooks"
                      description="Send a request to your endpoint URL above. Events will appear here live."
                      action={
                        <CopyButton
                          value={curlSnippet}
                          label="Copy test cURL"
                          successMessage="cURL snippet copied"
                        />
                      }
                    />
                  </div>
                ) : (
                  <div className="flex-1 divide-y divide-white/[0.06] overflow-y-auto min-h-[16rem]">
                    {events.map((ev) => {
                      const isSelected = selectedEventId === ev.id;
                      const isCompare = compareIds.includes(ev.id);
                      const isFresh = recentEventIds.has(ev.id);
                      const eventType =
                        getEventTypeFromPayload(ev) ||
                        (selectedEvent?.id === ev.id ? getEventTypeFromPayload(selectedEvent) : null);

                      return (
                        <div
                          key={ev.id}
                          onClick={() => openEventDetail(ev.id)}
                          className={`group flex items-start gap-2.5 px-3.5 py-3 cursor-pointer transition-colors ${
                            isFresh ? 'animate-row-enter ' : ''
                          }${
                            isSelected
                              ? 'bg-[#eab308]/[0.09] border-l-2 border-l-[#eab308]'
                              : 'hover:bg-[#1c1c20]/70 border-l-2 border-l-transparent'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isCompare}
                            onClick={(e) => toggleCompareId(e, ev.id)}
                            onChange={() => {}}
                            title="Select for diff comparison"
                            aria-label={`Select event ${ev.id} for comparison`}
                            className="mt-1 rounded border-white/20 bg-[#09090b] accent-sky-400 cursor-pointer shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-semibold text-zinc-100 truncate">
                                {eventType || `#${shortId(ev.id, 8)}`}
                              </span>
                              <span className="font-mono text-xs text-zinc-300 whitespace-nowrap tabular-nums">
                                {formatRelativeTime(ev.receivedAt)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <MethodBadge method={ev.method} />
                              <span className="font-mono text-xs text-zinc-300 tabular-nums">
                                #{shortId(ev.id, 8)}
                              </span>
                              <span className="font-mono text-xs text-zinc-300 tabular-nums ml-auto">
                                {formatBytes(ev.bodySizeBytes)}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 flex-wrap">
                              <SignatureBadge status={ev.signatureStatus} />
                              <ValidationBadge status={ev.validationStatus} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Pagination */}
                {eventsMeta.totalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-white/[0.08] bg-[#0f0f11] px-3.5 py-2 font-mono text-xs text-zinc-300 shrink-0">
                    <span className="tabular-nums">
                      Page {eventsMeta.page} / {eventsMeta.totalPages}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="xs"
                        disabled={eventsMeta.page <= 1}
                        onClick={() => setFilters((f) => ({ ...f, page: Math.max(1, f.page - 1) }))}
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="xs"
                        disabled={eventsMeta.page >= eventsMeta.totalPages}
                        onClick={() =>
                          setFilters((f) => ({ ...f, page: Math.min(eventsMeta.totalPages, f.page + 1) }))
                        }
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Detail Inspector */}
              <div className="xl:col-span-7 min-w-0 xl:h-[calc(100vh-14.5rem)] xl:min-h-[28rem]">
                <EventDetailPanel
                  event={selectedEvent}
                  timeline={eventTimeline}
                  deliveries={eventDeliveries}
                  loading={loadingDetail}
                  onReplay={(ev) => setReplayEvent(ev)}
                  onClose={() => {
                    setSelectedEventId(null);
                    setSelectedEvent(null);
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* DELIVERIES TAB */}
        {activeTab === 'deliveries' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <select
                  value={deliveryStatusFilter}
                  onChange={(e) => {
                    setDeliveryStatusFilter(e.target.value);
                    setDeliveriesMeta((prev) => ({ ...prev, page: 1 }));
                  }}
                  aria-label="Filter deliveries by status"
                  className="ui-select"
                >
                  {DELIVERY_STATUSES.map((s) => (
                    <option key={s || 'all'} value={s}>
                      {s || 'All statuses'}
                    </option>
                  ))}
                </select>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {deliveriesMeta.total} total deliveries
                </span>
              </div>
              <Button variant="secondary" size="sm" loading={batchReplaying} onClick={handleReplayFailed}>
                <RotateCcw className="w-3.5 h-3.5" />
                Replay failed (max 25)
              </Button>
            </div>

            {loadingDeliveries ? (
              <Spinner label="Loading delivery history…" />
            ) : deliveries.length === 0 ? (
              <EmptyState
                icon={RotateCcw}
                title="No replay deliveries yet"
                description="Select any captured event and click Replay to forward it to a staging or local destination."
              />
            ) : (
              <div className="rounded-xl border border-white/[0.08] bg-[#141417] overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-white/[0.08] bg-[#0f0f11] font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium">Event</th>
                      <th className="px-4 py-2.5 font-medium">Target URL</th>
                      <th className="px-4 py-2.5 font-medium">Code</th>
                      <th className="px-4 py-2.5 font-medium text-right">Latency</th>
                      <th className="px-4 py-2.5 font-medium text-right">Attempts</th>
                      <th className="px-4 py-2.5 font-medium text-right">Queued</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] font-mono text-xs">
                    {deliveries.map((d) => (
                      <tr key={d.id} className="hover:bg-[#1c1c20]/60 transition-colors">
                        <td className="px-4 py-3">
                          <DeliveryStatusBadge status={d.status} />
                        </td>
                        <td className="px-4 py-3 text-zinc-300 tabular-nums">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab('events');
                              openEventDetail(d.eventId);
                            }}
                            className="hover:text-[#facc15] underline decoration-dotted underline-offset-2 transition-colors"
                          >
                            #{shortId(d.eventId, 8)}
                          </button>
                        </td>
                        <td title={d.targetUrl} className="px-4 py-3 text-zinc-300 max-w-xs truncate">
                          {d.targetUrl}
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          {d.lastStatusCode != null ? (
                            <span
                              className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium ${
                                d.lastStatusCode >= 200 && d.lastStatusCode < 300
                                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                                  : d.lastStatusCode >= 400
                                    ? 'border-rose-500/25 bg-rose-500/10 text-rose-300'
                                    : 'border-amber-500/25 bg-amber-500/10 text-amber-300'
                              }`}
                            >
                              {d.lastStatusCode}
                            </span>
                          ) : (
                            <span className="text-zinc-500">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-zinc-300">
                          {formatDuration(d.lastDurationMs)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-zinc-400">
                          {d.attemptCount}/{d.maxAttempts}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-zinc-500 whitespace-nowrap">
                          {formatDateTime(d.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {deliveriesMeta.totalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-[#22252B] bg-[#0D0F12] px-4 py-2.5 font-mono text-[11px] text-slate-400">
                    <span className="tabular-nums">
                      Page {deliveriesMeta.page} / {deliveriesMeta.totalPages} ({deliveriesMeta.total} total)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="xs"
                        disabled={deliveriesMeta.page <= 1}
                        onClick={() => loadDeliveries(Math.max(1, deliveriesMeta.page - 1))}
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        Previous
                      </Button>
                      <Button
                        variant="secondary"
                        size="xs"
                        disabled={deliveriesMeta.page >= deliveriesMeta.totalPages}
                        onClick={() =>
                          loadDeliveries(Math.min(deliveriesMeta.totalPages, deliveriesMeta.page + 1))
                        }
                      >
                        Next
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && (
          <div className="mx-auto max-w-4xl space-y-4">
            <div className="rounded-xl border border-white/[0.08] bg-[#141417] p-5 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-100">Endpoint settings</h2>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Set the replay URL, signature header, how long to keep events, and data check rules.
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
                  <Settings className="w-3.5 h-3.5" />
                  Edit config
                </Button>
              </div>

              <dl className="grid sm:grid-cols-2 gap-3 text-xs font-mono">
                <div className="rounded-lg border border-white/[0.08] bg-[#09090b] p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <dt className="text-zinc-500 text-[10px] uppercase tracking-wider">Slug</dt>
                    <dd className="mt-1 text-zinc-200 truncate">{endpoint.slug}</dd>
                  </div>
                  <CopyButton value={endpoint.slug} size="xs" successMessage="Slug copied" />
                </div>
                <div className="rounded-lg border border-white/[0.08] bg-[#09090b] p-3">
                  <dt className="text-zinc-500 text-[10px] uppercase tracking-wider">Keep events for</dt>
                  <dd className="mt-1 text-zinc-200 tabular-nums">{endpoint.retentionDays ?? 30} days</dd>
                </div>
                <div className="rounded-lg border border-white/[0.08] bg-[#09090b] p-3 sm:col-span-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <dt className="text-zinc-500 text-[10px] uppercase tracking-wider">Default Replay URL</dt>
                    <dd className="mt-1 text-zinc-200 break-all">
                      {endpoint.destinationUrl || 'Not configured'}
                    </dd>
                  </div>
                  {endpoint.destinationUrl && (
                    <CopyButton value={endpoint.destinationUrl} size="xs" successMessage="Replay URL copied" />
                  )}
                </div>
                <div className="rounded-lg border border-white/[0.08] bg-[#09090b] p-3">
                  <dt className="text-zinc-500 text-[10px] uppercase tracking-wider">Verify Signature</dt>
                  <dd className="mt-1">
                    {endpoint.signatureConfig?.enabled ? (
                      <span className="text-emerald-400">
                        Enabled ({endpoint.signatureConfig.headerName})
                      </span>
                    ) : (
                      <span className="text-zinc-400">Disabled</span>
                    )}
                  </dd>
                </div>
                <div className="rounded-lg border border-white/[0.08] bg-[#09090b] p-3">
                  <dt className="text-zinc-500 text-[10px] uppercase tracking-wider">Secret Hint</dt>
                  <dd className="mt-1 text-zinc-200 tabular-nums">{endpoint.signatureConfig?.secretHint || '—'}</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#141417] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">Replace signing secret</h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Stops accepting the old secret right away and shows the new secret once.
                </p>
              </div>
              <Button variant="secondary" size="sm" loading={rotatingSecret} onClick={handleRotateSecret}>
                <KeyRound className="w-3.5 h-3.5" />
                New secret
              </Button>
            </div>

            <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-rose-200">Delete endpoint</h3>
                <p className="mt-0.5 text-xs text-rose-200/70">
                  Stops accepting requests right away and deletes all saved events and deliveries in the background.
                </p>
              </div>
              <Button variant="danger" size="sm" onClick={() => setDeleteConfirmOpen(true)}>
                <Trash2 className="w-3.5 h-3.5" />
                Delete endpoint
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <CompareModal
        open={compareModalOpen}
        onClose={() => setCompareModalOpen(false)}
        diff={compareDiff}
        leftEventId={compareIds[0]}
        rightEventId={compareIds[1]}
        loading={loadingCompare}
      />

      <ReplayModal
        open={Boolean(replayEvent)}
        onClose={() => setReplayEvent(null)}
        event={replayEvent}
        defaultTargetUrl={endpoint.destinationUrl}
        onConfirm={handleReplayConfirm}
        submitting={replaying}
      />

      <EndpointModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        initialEndpoint={endpoint}
        onSubmit={handleSaveEdit}
        submitting={savingEdit}
      />

      <Modal
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title={`Delete "${endpoint.name}"?`}
        description="This action cannot be undone. Incoming webhooks to this URL will return 404."
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteConfirmOpen(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="dangerSolid" loading={deleting} onClick={handleDeleteEndpoint}>
              Delete permanently
            </Button>
          </>
        }
      >
        <p className="text-xs text-slate-300 leading-relaxed">
          All associated event logs, timelines, and delivery history will be removed asynchronously by the cleanup worker.
        </p>
      </Modal>
    </AppShell>
  );
}
