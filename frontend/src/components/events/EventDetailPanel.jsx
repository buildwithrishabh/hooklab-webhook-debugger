import { useState } from 'react';
import {
  AlertTriangle,
  Clock,
  RotateCcw,
  Send,
  Webhook,
  X,
} from 'lucide-react';
import {
  DeliveryStatusBadge,
  MethodBadge,
  SignatureBadge,
  ValidationBadge,
} from '../ui/Badges.jsx';
import { Button } from '../ui/Button.jsx';
import { CopyButton } from '../ui/CopyButton.jsx';
import { JsonViewer } from '../ui/JsonViewer.jsx';
import { EventDetailSkeleton } from '../ui/Skeleton.jsx';
import {
  formatBytes,
  formatDateTime,
  formatDuration,
  shortId,
} from '../../lib/format.js';

const TABS = [
  { id: 'body', label: 'Body' },
  { id: 'headers', label: 'Headers' },
  { id: 'validation', label: 'Checks' },
  { id: 'timeline', label: 'History' },
  { id: 'deliveries', label: 'Deliveries' },
];

function extractEventType(event) {
  const body = event?.parsedBody;
  if (!body || typeof body !== 'object') return null;
  if (typeof body.type === 'string' && body.type.trim()) return body.type.trim();
  if (typeof body.event === 'string' && body.event.trim()) return body.event.trim();
  return null;
}

function KeyValueTable({ data, emptyText = 'None' }) {
  const entries = Object.entries(data || {});
  if (entries.length === 0) {
    return (
      <div className="rounded-lg border border-white/[0.08] bg-[#09090b] px-4 py-6 text-center font-mono text-xs text-zinc-400">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-white/[0.08] bg-[#09090b] overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <tbody className="divide-y divide-white/[0.06] font-mono text-xs">
          {entries.map(([key, value]) => (
            <tr key={key} className="hover:bg-[#141417]/80">
              <td className="px-3 py-2 text-sky-300 align-top whitespace-nowrap w-[35%] max-w-[14rem] truncate">
                {key}
              </td>
              <td className="px-3 py-2 text-zinc-200 break-all align-top">
                {typeof value === 'string' ? value : JSON.stringify(value)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EventDetailPanel({
  event,
  timeline = [],
  deliveries = [],
  loading,
  onReplay,
  onClose,
}) {
  const [activeTab, setActiveTab] = useState('body');

  if (loading) {
    return <EventDetailSkeleton />;
  }

  if (!event) {
    return (
      <div className="h-full min-h-[22rem] flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#141417]/60 p-8 text-center">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/[0.1] bg-[#0f0f11] text-zinc-300">
          <Webhook className="w-5 h-5" />
        </div>
        <p className="mt-4 text-sm font-medium text-zinc-100">Select an event to inspect</p>
        <p className="mt-1 text-xs text-zinc-400 max-w-xs">
          Inspect headers, raw JSON body, signature checks, history, and delivery attempts.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3 font-mono text-xs text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <kbd className="kbd">j</kbd>
            <kbd className="kbd">k</kbd>
            <span>navigate</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd className="kbd">R</kbd>
            <span>replay</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd className="kbd">/</kbd>
            <span>filter</span>
          </span>
        </div>
      </div>
    );
  }

  const eventType = extractEventType(event);
  const validationErrors = event.validationErrors || [];

  return (
    <div className="card-surface flex h-full flex-col rounded-xl overflow-hidden">
      {/* Header */}
      <div className="border-b border-white/[0.08] bg-[#0f0f11] px-4 py-3 space-y-2.5 shrink-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex items-center gap-2 flex-wrap">
            <MethodBadge method={event.method} />
            <span className="font-mono text-sm font-semibold text-zinc-100 truncate max-w-[20rem] sm:max-w-md">
              {eventType || `#${shortId(event.id, 8)}`}
            </span>
            <CopyButton
              value={event.id}
              label={`#${shortId(event.id, 8)}`}
              size="xs"
              successMessage="Event ID copied"
            />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button variant="primary" size="sm" onClick={() => onReplay?.(event)}>
              <Send className="w-3.5 h-3.5" />
              Replay
            </Button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close inspector"
                className="rounded p-1.5 text-zinc-400 hover:bg-[#1c1c20] hover:text-white xl:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Metadata strip */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono text-zinc-300 tabular-nums">
          <SignatureBadge status={event.signatureStatus} />
          <ValidationBadge status={event.validationStatus} />
          <span className="inline-flex items-center gap-1.5 text-zinc-300">
            <Clock className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
            {formatDateTime(event.receivedAt)}
          </span>
          <span className="text-zinc-300">{formatBytes(event.bodySizeBytes)}</span>
          {event.sourceIp && <span className="text-zinc-400">ip: {event.sourceIp}</span>}
          <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300 font-medium">
            {event.responseStatus ?? 200} OK
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-white/[0.08] bg-[#09090b] px-3 py-1.5 shrink-0">
        {TABS.map((tab) => {
          const badge =
            tab.id === 'validation' && validationErrors.length > 0
              ? validationErrors.length
              : tab.id === 'deliveries' && deliveries.length > 0
                ? deliveries.length
                : tab.id === 'timeline' && timeline.length > 0
                  ? timeline.length
                  : null;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'bg-[#1c1c20] text-zinc-100'
                  : 'text-zinc-400 hover:bg-[#141417] hover:text-zinc-200'
              }`}
            >
              <span>{tab.label}</span>
              {badge !== null && (
                <span
                  className={`rounded-full px-1.5 py-0 font-mono text-xs tabular-nums ${
                    tab.id === 'validation' && validationErrors.length > 0
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-white/10 text-zinc-200'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Body — independently scrollable */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {activeTab === 'body' && (
          <JsonViewer
            data={event.parsedBody}
            rawText={event.rawBody}
            title={event.contentType || 'raw body'}
            maxHeight="none"
          />
        )}

        {activeTab === 'headers' && (
          <div className="space-y-4">
            <div>
              <h4 className="mb-2 text-xs font-mono uppercase tracking-wider text-zinc-400">
                Request Headers ({Object.keys(event.headers || {}).length})
              </h4>
              <KeyValueTable data={event.headers} emptyText="No headers recorded" />
            </div>
            <div>
              <h4 className="mb-2 text-xs font-mono uppercase tracking-wider text-zinc-400">
                Query Parameters ({Object.keys(event.query || {}).length})
              </h4>
              <KeyValueTable data={event.query} emptyText="No query parameters" />
            </div>
          </div>
        )}

        {activeTab === 'validation' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#09090b] px-3.5 py-2.5">
              <span className="text-xs text-zinc-200">Data check status</span>
              <ValidationBadge status={event.validationStatus} />
            </div>

            {validationErrors.length === 0 ? (
              <div className="rounded-lg border border-white/[0.08] bg-[#09090b] px-4 py-8 text-center font-mono text-xs text-zinc-300">
                {event.validationStatus === 'not_configured'
                  ? 'No data check rules are set up for this endpoint yet.'
                  : event.validationStatus === 'skipped_non_json'
                    ? 'This request is not JSON, so data checks were skipped.'
                    : 'All data check rules passed.'}
              </div>
            ) : (
              <div className="space-y-2">
                {validationErrors.map((err, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5"
                  >
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div className="font-mono text-xs">
                      <p className="text-rose-200 font-medium">{err.field || 'payload'}</p>
                      <p className="text-rose-300 mt-0.5">{err.message || JSON.stringify(err)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'timeline' && (
          <div className="space-y-0">
            {timeline.length === 0 ? (
              <p className="py-8 text-center font-mono text-xs text-zinc-400">
                No event history yet.
              </p>
            ) : (
              <ol className="divide-y divide-white/[0.06]">
                {timeline.map((item) => (
                  <li key={item.id} className="grid sm:grid-cols-12 gap-1 sm:gap-3 py-2.5 text-xs">
                    <span className="sm:col-span-3 font-mono text-zinc-400 tabular-nums">
                      {formatDateTime(item.occurredAt)}
                    </span>
                    <span className="sm:col-span-3 font-mono font-medium text-emerald-300">
                      {item.type}
                    </span>
                    <span className="sm:col-span-6 text-zinc-200">{item.message}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {activeTab === 'deliveries' && (
          <div>
            {deliveries.length === 0 ? (
              <div className="py-8 text-center space-y-2.5">
                <p className="font-mono text-xs text-zinc-400">This event has not been resent yet.</p>
                <Button variant="secondary" size="sm" onClick={() => onReplay?.(event)}>
                  <RotateCcw className="w-3.5 h-3.5" />
                  Resend now
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {deliveries.map((d) => (
                  <div key={d.id} className="py-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <DeliveryStatusBadge status={d.status} />
                      <div className="flex items-center gap-3 font-mono text-xs text-zinc-300 tabular-nums">
                        <span>HTTP {d.lastStatusCode ?? '—'}</span>
                        <span>{formatDuration(d.lastDurationMs)}</span>
                        <span>
                          {d.attemptCount}/{d.maxAttempts} tries
                        </span>
                      </div>
                    </div>
                    <p className="font-mono text-xs text-zinc-200 truncate">{d.targetUrl}</p>
                    <p className="font-mono text-xs text-zinc-400 tabular-nums">
                      {formatDateTime(d.createdAt)} · #{shortId(d.id, 8)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
