import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  MinusCircle,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';

const METHOD_STYLES = {
  POST: 'text-sky-300 bg-sky-500/10 border-sky-500/30',
  GET: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
  PUT: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
  PATCH: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
  DELETE: 'text-rose-300 bg-rose-500/10 border-rose-500/30',
  HEAD: 'text-zinc-200 bg-zinc-500/10 border-zinc-500/30',
  OPTIONS: 'text-zinc-200 bg-zinc-500/10 border-zinc-500/30',
};

export function MethodBadge({ method, className = '' }) {
  const m = (method || 'POST').toUpperCase();
  const style = METHOD_STYLES[m] || METHOD_STYLES.OPTIONS;
  return (
    <span
      className={`inline-flex items-center justify-center rounded border px-1.5 py-0.5 font-mono text-xs font-semibold uppercase tracking-wide whitespace-nowrap shrink-0 min-w-[3.5rem] tabular-nums ${style} ${className}`}
    >
      {m}
    </span>
  );
}

export function SignatureBadge({ status }) {
  if (status === 'valid') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs text-emerald-300 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
        sig ok
      </span>
    );
  }
  if (status === 'invalid') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs text-rose-300 whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
        sig invalid
      </span>
    );
  }
  if (status === 'missing') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs text-amber-300 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
        sig missing
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs text-zinc-400 whitespace-nowrap">
      <MinusCircle className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
      no sig
    </span>
  );
}

export function ValidationBadge({ status }) {
  if (status === 'valid') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs text-emerald-300 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
        checks ok
      </span>
    );
  }
  if (status === 'invalid') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs text-rose-300 whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
        checks failed
      </span>
    );
  }
  if (status === 'skipped_non_json') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs text-zinc-300 whitespace-nowrap">
        <MinusCircle className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
        non-json
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs text-zinc-400 whitespace-nowrap">
      <MinusCircle className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
      no checks
    </span>
  );
}

export function DeliveryStatusBadge({ status }) {
  const styles = {
    succeeded: {
      pill: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
      Icon: CheckCircle2,
      iconCls: 'text-emerald-400',
    },
    failed: {
      pill: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
      Icon: XCircle,
      iconCls: 'text-rose-400',
    },
    in_progress: {
      pill: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
      Icon: Loader2,
      iconCls: 'text-amber-400 animate-spin',
    },
    queued: {
      pill: 'border-zinc-500/30 bg-zinc-500/10 text-zinc-200',
      Icon: Clock,
      iconCls: 'text-zinc-300',
    },
  };
  const s = styles[status] || styles.queued;
  const Icon = s.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-xs font-medium whitespace-nowrap ${s.pill}`}
    >
      <Icon className={`w-3.5 h-3.5 shrink-0 ${s.iconCls}`} aria-hidden="true" />
      {status}
    </span>
  );
}

export function LiveIndicator({ state = 'offline' }) {
  const config =
    state === 'live'
      ? {
          cls: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
          Icon: Wifi,
          iconCls: 'text-emerald-400',
          label: 'Live',
        }
      : state === 'connecting'
        ? {
            cls: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
            Icon: Loader2,
            iconCls: 'text-amber-400 animate-spin',
            label: 'Connecting',
          }
        : {
            cls: 'text-amber-300 border-amber-500/35 bg-amber-500/10',
            Icon: WifiOff,
            iconCls: 'text-amber-400',
            label: 'Disconnected',
          };

  const Icon = config.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs font-medium whitespace-nowrap ${config.cls}`}
    >
      <Icon className={`w-3.5 h-3.5 shrink-0 ${config.iconCls}`} aria-hidden="true" />
      {config.label}
    </span>
  );
}
