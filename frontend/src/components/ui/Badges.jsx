const METHOD_STYLES = {
  POST: 'text-[#FACC15]',
  GET: 'text-[#7DD3FC]',
  PUT: 'text-[#FDBA74]',
  PATCH: 'text-[#C4B5FD]',
  DELETE: 'text-[#FCA5A5]',
  HEAD: 'text-[#A1A8B3]',
  OPTIONS: 'text-[#A1A8B3]',
};

export function MethodBadge({ method, className = '' }) {
  const m = (method || 'POST').toUpperCase();
  const color = METHOD_STYLES[m] || METHOD_STYLES.OPTIONS;
  return (
    <span
      className={`inline-flex items-center font-mono text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap shrink-0 min-w-[3rem] ${color} ${className}`}
    >
      {m}
    </span>
  );
}

export function SignatureBadge({ status }) {
  if (status === 'valid') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#FACC15] whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-[#EAB308]" />
        sig ok
      </span>
    );
  }
  if (status === 'invalid') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#FCA5A5] whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444]" />
        sig invalid
      </span>
    );
  }
  if (status === 'missing') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#FDBA74] whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-[#FB923C]" />
        sig missing
      </span>
    );
  }
  return (
    <span className="inline-flex items-center font-mono text-[11px] text-[#6B7280] whitespace-nowrap">
      no sig
    </span>
  );
}

export function ValidationBadge({ status }) {
  if (status === 'valid') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#A1A8B3] whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-[#EAB308]" />
        checks ok
      </span>
    );
  }
  if (status === 'invalid') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#FCA5A5] whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444]" />
        checks failed
      </span>
    );
  }
  if (status === 'skipped_non_json') {
    return (
      <span className="inline-flex items-center font-mono text-[11px] text-[#7E8694] whitespace-nowrap">
        non-json
      </span>
    );
  }
  return (
    <span className="inline-flex items-center font-mono text-[11px] text-[#6B7280] whitespace-nowrap">
      no checks
    </span>
  );
}

export function DeliveryStatusBadge({ status }) {
  const styles = {
    succeeded: { dot: 'bg-[#EAB308]', text: 'text-[#FACC15]' },
    failed: { dot: 'bg-[#EF4444]', text: 'text-[#FCA5A5]' },
    delivering: { dot: 'bg-[#38BDF8] animate-live-dot', text: 'text-[#7DD3FC]' },
    retrying: { dot: 'bg-[#FB923C] animate-live-dot', text: 'text-[#FDBA74]' },
    queued: { dot: 'bg-[#6B7280]', text: 'text-[#A1A8B3]' },
  };
  const s = styles[status] || styles.queued;
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-medium whitespace-nowrap ${s.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {status}
    </span>
  );
}

export function LiveIndicator({ state = 'offline' }) {
  const config =
    state === 'live'
      ? { dot: 'bg-[#EAB308] animate-live-dot', text: 'text-[#FACC15]', label: 'Live' }
      : state === 'connecting'
        ? { dot: 'bg-[#FB923C] animate-live-dot', text: 'text-[#FDBA74]', label: 'Connecting' }
        : { dot: 'bg-[#6B7280]', text: 'text-[#7E8694]', label: 'Offline' };

  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-medium whitespace-nowrap px-1.5 ${config.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
      {config.label}
    </span>
  );
}
