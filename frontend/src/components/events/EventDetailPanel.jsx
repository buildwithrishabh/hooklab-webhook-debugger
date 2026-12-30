import { useState } from 'react';
import {
  AlertTriangle,
  Clock,
  RotateCcw,
  Send,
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
import { Spinner } from '../ui/Spinner.jsx';
import {
  formatBytes,
  formatDateTime,
  formatDuration,
  shortId,
} from '../../lib/format.js';

const TABS = [
  { id: 'body', label: 'Body' },
  { id: 'headers', label: 'Headers & Query' },
  { id: 'validation', label: 'Validation' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'deliveries', label: 'Deliveries' },
];

function KeyValueTable({ data, emptyText = 'None' }) {
  const entries = Object.entries(data || {});
  if (entries.length === 0) {
    return (
      <div className="rounded-lg border border-[#1e2736] bg-[#0a0d14] px-4 py-6 text-center font-mono text-xs text-slate-500">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[#1e2736] bg-[#0a0d14] overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <tbody className="divide-y divide-[#1e2736] font-mono text-xs">
          {entries.map(([key, value]) => (
            <tr key={key} className="hover:bg-[#111722]/70">
              <td className="px-3 py-2 text-sky-300 align-top whitespace-nowrap w-[35%] max-w-[14rem] truncate">
                {key}
              </td>
              <td className="px-3 py-2 text-slate-200 break-all align-top">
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
    return (
      <div className="h-full flex items-center justify-center rounded-xl border border-[#1e2736] bg-[#0d1118] p-8">
        <Spinner label="Loading event details…" />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="h-full min-h-[20rem] flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2b374d] bg-[#0b0f16]/60 p-8 text-center">
        <p className="text-sm font-medium text-slate-300">Select an event to inspect</p>
        <p className="mt-1 text-xs text-slate-500">
          Use <kbd className="kbd">j</kbd> / <kbd className="kbd">k</kbd> to step through captured webhooks.
        </p>
      </div>
    );
  }

  const validationErrors = event.validationErrors || [];

  return (
    <div className="flex flex-col rounded-xl border border-[#1e2736] bg-[#0d1118] overflow-hidden">
      {/* Header */}
      <div className="border-b border-[#1e2736] bg-[#0f141e] px-4 py-3 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex items-center gap-2 flex-wrap">
            <MethodBadge method={event.method} />
            <code className="font-mono text-xs text-white truncate max-w-[18rem] sm:max-w-md">
              {event.path}
            </code>
            <CopyButton
              value={event.id}
              label={`#${shortId(event.id, 8)}`}
              size="xs"
              successMessage="Event ID copied"
            />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button variant="primary" size="xs" onClick={() => onReplay?.(event)}>
              <Send className="w-3 h-3" />
              Replay
            </Button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close inspector"
                className="rounded p-1 text-slate-400 hover:bg-[#1a2436] hover:text-white xl:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Metadata strip */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-mono text-slate-400 tabular-nums">
          <SignatureBadge status={event.signatureStatus} />
          <ValidationBadge status={event.validationStatus} />
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3 h-3 text-slate-500" />
            {formatDateTime(event.receivedAt)}
          </span>
          <span>{formatBytes(event.bodySizeBytes)}</span>
          {event.sourceIp && <span className="text-slate-500">ip: {event.sourceIp}</span>}
          <span className="text-emerald-300">{event.responseStatus ?? 200}</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[#1e2736] bg-[#0a0d14] px-3 py-1.5 shrink-0">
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
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'bg-[#1a2436] text-white'
                  : 'text-slate-400 hover:bg-[#111722] hover:text-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              {badge !== null && (
                <span
                  className={`rounded-full px-1.5 py-0 font-mono text-[10px] tabular-nums ${
                    tab.id === 'validation' && validationErrors.length > 0
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-[#2b374d] text-slate-300'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="p-4 space-y-4 overflow-y-auto max-h-[calc(100vh-18rem)]">
        {activeTab === 'body' && (
          <JsonViewer
            data={event.parsedBody}
            rawText={event.rawBody}
            title={event.contentType || 'raw body'}
            maxHeight="32rem"
          />
        )}

        {activeTab === 'headers' && (
          <div className="space-y-4">
            <div>
              <h4 className="mb-2 text-[11px] font-mono uppercase tracking-wider text-slate-500">
                Request Headers ({Object.keys(event.headers || {}).length})
              </h4>
              <KeyValueTable data={event.headers} emptyText="No headers recorded" />
            </div>
            <div>
              <h4 className="mb-2 text-[11px] font-mono uppercase tracking-wider text-slate-500">
                Query Parameters ({Object.keys(event.query || {}).length})
              </h4>
              <KeyValueTable data={event.query} emptyText="No query parameters" />
            </div>
          </div>
        )}

        {activeTab === 'validation' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-[#1e2736] bg-[#0a0d14] px-3.5 py-2.5">
              <span className="text-xs text-slate-300">Schema validation status</span>
              <ValidationBadge status={event.validationStatus} />
            </div>

            {validationErrors.length === 0 ? (
              <div className="rounded-lg border border-[#1e2736] bg-[#0a0d14] px-4 py-8 text-center font-mono text-xs text-slate-400">
                {event.validationStatus === 'not_configured'
                  ? 'No validation rules configured on this endpoint.'
                  : event.validationStatus === 'skipped_non_json'
                    ? 'Payload is not JSON — validation was skipped.'
                    : 'All configured JSON validation rules passed.'}
              </div>
            ) : (
              <div className="space-y-2">
                {validationErrors.map((err, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/[0.07] px-3.5 py-2.5"
                  >
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div className="font-mono text-xs">
                      <p className="text-rose-200 font-medium">{err.field || 'payload'}</p>
                      <p className="text-rose-300/85 mt-0.5">{err.message || JSON.stringify(err)}</p>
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
              <p className="rounded-lg border border-[#1e2736] bg-[#0a0d14] px-4 py-8 text-center font-mono text-xs text-slate-500">
                No timeline events recorded yet.
              </p>
            ) : (
              <ol className="relative border-l border-[#2b374d] ml-2 space-y-4">
                {timeline.map((item) => (
                  <li key={item.id} className="ml-4">
                    <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full border border-[#0d1118] bg-emerald-400" />
                    <div className="rounded-lg border border-[#1e2736] bg-[#0a0d14] px-3 py-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-mono text-[11px] font-semibold text-emerald-300">
                          {item.type}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                          {formatDateTime(item.occurredAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-300">{item.message}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {activeTab === 'deliveries' && (
          <div className="space-y-2.5">
            {deliveries.length === 0 ? (
              <div className="rounded-lg border border-[#1e2736] bg-[#0a0d14] px-4 py-8 text-center space-y-2">
                <p className="font-mono text-xs text-slate-500">No replay deliveries yet for this event.</p>
                <Button variant="secondary" size="xs" onClick={() => onReplay?.(event)}>
                  <RotateCcw className="w-3 h-3" />
                  Replay now
                </Button>
              </div>
            ) : (
              deliveries.map((d) => (
                <div
                  key={d.id}
                  className="rounded-lg border border-[#1e2736] bg-[#0a0d14] px-3.5 py-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <DeliveryStatusBadge status={d.status} />
                    <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400 tabular-nums">
                      <span>HTTP {d.lastStatusCode ?? '—'}</span>
                      <span>{formatDuration(d.lastDurationMs)}</span>
                      <span>
                        {d.attemptCount}/{d.maxAttempts} tries
                      </span>
                    </div>
                  </div>
                  <p className="font-mono text-[11px] text-slate-300 truncate">{d.targetUrl}</p>
                  <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                    Queued {formatDateTime(d.createdAt)} · id #{shortId(d.id, 8)}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
