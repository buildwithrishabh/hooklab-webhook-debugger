const METHOD_STYLES = {
  POST: 'text-sky-300 bg-sky-500/10 border-sky-500/25',
  GET: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25',
  PUT: 'text-amber-300 bg-amber-500/10 border-amber-500/25',
  PATCH: 'text-amber-300 bg-amber-500/10 border-amber-500/25',
  DELETE: 'text-rose-300 bg-rose-500/10 border-rose-500/25',
  HEAD: 'text-zinc-300 bg-zinc-500/10 border-zinc-500/25',
  OPTIONS: 'text-zinc-300 bg-zinc-500/10 border-zinc-500/25',
};

export function MethodBadge({ method, className = '' }) {
  const m = (method || 'POST').toUpperCase();
  const style = METHOD_STYLES[m] || METHOD_STYLES.OPTIONS;
  return (
    <span
      className={`inline-flex items-center justify-center rounded border px-1.5 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wide whitespace-nowrap shrink-0 min-w-[3.25rem] tabular-nums ${style} ${className}`}
    >
      {m}
    </span>
  );
}

export function SignatureBadge({ status }) {
  if (status === 'valid') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-400 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
        sig ok
      </span>
    );
  }
  if (status === 'invalid') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-rose-400 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
        sig invalid
      </span>
    );
  }
  if (status === 'missing') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-amber-400 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
        sig missing
      </span>
    );
  }
  return (
    <span className="inline-flex items-center font-mono text-[11px] text-zinc-500 whitespace-nowrap">
      no sig
    </span>
  );
}

export function ValidationBadge({ status }) {
  if (status === 'valid') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-400 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
        checks ok
      </span>
    );
  }
  if (status === 'invalid') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-rose-400 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
        checks failed
      </span>
    );
  }
  if (status === 'skipped_non_json') {
    return (
      <span className="inline-flex items-center font-mono text-[11px] text-zinc-400 whitespace-nowrap">
        non-json
      </span>
    );
  }
  return (
    <span className="inline-flex items-center font-mono text-[11px] text-zinc-500 whitespace-nowrap">
      no checks
    </span>
  );
}

export function DeliveryStatusBadge({ status }) {
  const styles = {
    succeeded: {
      pill: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
      dot: 'bg-emerald-400',
    },
    failed: {
      pill: 'border-rose-500/25 bg-rose-500/10 text-rose-300',
      dot: 'bg-rose-400',
    },
    in_progress: {
      pill: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
      dot: 'bg-amber-400 animate-live-dot',
    },
    queued: {
      pill: 'border-zinc-500/25 bg-zinc-500/10 text-zinc-300',
      dot: 'bg-zinc-400',
    },
  };
  const s = styles[status] || styles.queued;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-medium whitespace-nowrap ${s.pill}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {status}
    </span>
  );
}

export function LiveIndicator({ state = 'offline' }) {
  const config =
    state === 'live'
      ? { dot: 'bg-emerald-400 animate-live-dot', text: 'text-emerald-300 border-emerald-500/25 bg-emerald-500/10', label: 'Live' }
      : state === 'connecting'
        ? { dot: 'bg-amber-400 animate-live-dot', text: 'text-amber-300 border-amber-500/25 bg-amber-500/10', label: 'Connecting' }
        : { dot: 'bg-zinc-500', text: 'text-zinc-400 border-white/10 bg-white/[0.03]', label: 'Offline' };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap ${config.text}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
      {config.label}
    </span>
  );
}
