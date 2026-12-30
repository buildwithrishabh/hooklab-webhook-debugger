import { CheckCircle2, HelpCircle, ShieldAlert, ShieldCheck, ShieldOff, XCircle } from 'lucide-react';

const METHOD_STYLES = {
  POST: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/25',
  GET: 'bg-sky-500/12 text-sky-300 border-sky-500/25',
  PUT: 'bg-amber-500/12 text-amber-300 border-amber-500/25',
  PATCH: 'bg-violet-500/12 text-violet-300 border-violet-500/25',
  DELETE: 'bg-rose-500/12 text-rose-300 border-rose-500/25',
  HEAD: 'bg-slate-500/15 text-slate-300 border-slate-500/25',
  OPTIONS: 'bg-slate-500/15 text-slate-300 border-slate-500/25',
};

export function MethodBadge({ method, className = '' }) {
  const m = (method || 'POST').toUpperCase();
  const style = METHOD_STYLES[m] || METHOD_STYLES.OPTIONS;
  return (
    <span
      className={`inline-flex items-center justify-center font-mono text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0 min-w-[3.1rem] ${style} ${className}`}
    >
      {m}
    </span>
  );
}

export function SignatureBadge({ status }) {
  switch (status) {
    case 'valid':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium px-1.5 py-0.5 rounded border bg-emerald-500/10 text-emerald-300 border-emerald-500/25 whitespace-nowrap">
          <ShieldCheck className="w-3 h-3" />
          valid
        </span>
      );
    case 'invalid':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium px-1.5 py-0.5 rounded border bg-rose-500/10 text-rose-300 border-rose-500/25 whitespace-nowrap">
          <ShieldAlert className="w-3 h-3" />
          invalid
        </span>
      );
    case 'missing':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium px-1.5 py-0.5 rounded border bg-amber-500/10 text-amber-300 border-amber-500/25 whitespace-nowrap">
          <ShieldOff className="w-3 h-3" />
          missing
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center font-mono text-[11px] px-1.5 py-0.5 rounded border bg-slate-800/60 text-slate-400 border-slate-700/60 whitespace-nowrap">
          no sig
        </span>
      );
  }
}

export function ValidationBadge({ status }) {
  switch (status) {
    case 'valid':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium px-1.5 py-0.5 rounded border bg-emerald-500/10 text-emerald-300 border-emerald-500/25 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3" />
          schema ok
        </span>
      );
    case 'invalid':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium px-1.5 py-0.5 rounded border bg-rose-500/10 text-rose-300 border-rose-500/25 whitespace-nowrap">
          <XCircle className="w-3 h-3" />
          invalid
        </span>
      );
    case 'skipped_non_json':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] px-1.5 py-0.5 rounded border bg-slate-800/60 text-slate-400 border-slate-700/60 whitespace-nowrap">
          <HelpCircle className="w-3 h-3" />
          non-json
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center font-mono text-[11px] px-1.5 py-0.5 rounded border bg-slate-800/40 text-slate-500 border-slate-800 whitespace-nowrap">
          unvalidated
        </span>
      );
  }
}

export function DeliveryStatusBadge({ status }) {
  const map = {
    succeeded: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/25',
    failed: 'bg-rose-500/12 text-rose-300 border-rose-500/25',
    delivering: 'bg-sky-500/12 text-sky-300 border-sky-500/25',
    retrying: 'bg-amber-500/12 text-amber-300 border-amber-500/25',
    queued: 'bg-slate-700/40 text-slate-300 border-slate-600/50',
  };
  const cls = map[status] || map.queued;
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-medium px-2 py-0.5 rounded border whitespace-nowrap ${cls}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          status === 'succeeded'
            ? 'bg-emerald-400'
            : status === 'failed'
              ? 'bg-rose-400'
              : status === 'delivering'
                ? 'bg-sky-400 animate-live-dot'
                : status === 'retrying'
                  ? 'bg-amber-400 animate-live-dot'
                  : 'bg-slate-400'
        }`}
      />
      {status}
    </span>
  );
}

export function LiveIndicator({ state = 'offline' }) {
  const config =
    state === 'live'
      ? {
          dot: 'bg-emerald-400 animate-live-dot',
          text: 'text-emerald-300',
          border: 'border-emerald-500/30 bg-emerald-500/10',
          label: 'Live',
        }
      : state === 'connecting'
        ? {
            dot: 'bg-amber-400 animate-live-dot',
            text: 'text-amber-300',
            border: 'border-amber-500/30 bg-amber-500/10',
            label: 'Connecting',
          }
        : {
            dot: 'bg-slate-500',
            text: 'text-slate-400',
            border: 'border-[#2b374d] bg-[#111722]',
            label: 'Offline',
          };

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-medium px-2 py-0.5 rounded-full border whitespace-nowrap ${config.border} ${config.text}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
      {config.label}
    </span>
  );
}
