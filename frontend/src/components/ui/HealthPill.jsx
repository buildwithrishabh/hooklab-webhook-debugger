import { useEffect, useState } from 'react';
import { fetchHealthReady } from '../../lib/api.js';

export function HealthPill({ compact = false }) {
  const [health, setHealth] = useState({ status: 'checking', mongodb: 'checking', redis: 'checking' });

  useEffect(() => {
    let active = true;
    let inFlightController = null;

    const load = () => {
      if (document.visibilityState === 'hidden') return;
      inFlightController?.abort();
      const controller = new AbortController();
      inFlightController = controller;

      fetchHealthReady({ signal: controller.signal })
        .then((res) => {
          if (active && !controller.signal.aborted) setHealth(res);
        })
        .catch((err) => {
          if (err?.name === 'AbortError') return;
          if (active) setHealth({ status: 'unreachable', mongodb: 'down', redis: 'down' });
        });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        load();
      }
    };

    load();
    const timer = setInterval(load, 30_000);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      active = false;
      inFlightController?.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const isReady = health.status === 'ready';
  const isChecking = health.status === 'checking';

  const dotCls = isReady
    ? 'bg-emerald-400'
    : isChecking
      ? 'bg-amber-400 animate-live-dot'
      : 'bg-rose-400';

  if (compact) {
    return (
      <div
        title={`API: ${health.status} | MongoDB: ${health.mongodb} | Redis: ${health.redis}`}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${
          isReady
            ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
            : isChecking
              ? 'border-amber-500/25 bg-amber-500/10 text-amber-300'
              : 'border-rose-500/25 bg-rose-500/10 text-rose-300'
        }`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${dotCls}`} />
        <span>{isReady ? 'API Ready' : isChecking ? 'Checking' : 'Degraded'}</span>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-white/[0.08] bg-[#09090b] p-2.5 text-[11px] font-mono">
      <div className="flex items-center justify-between">
        <span className="text-zinc-400">System</span>
        <span
          className={`inline-flex items-center gap-1.5 ${
            isReady ? 'text-emerald-300' : isChecking ? 'text-amber-300' : 'text-rose-300'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${dotCls}`} />
          {health.status}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px]">
        <div className="flex items-center justify-between rounded border border-white/[0.06] bg-[#141417] px-2 py-1">
          <span className="text-zinc-400">mongo</span>
          <span className={health.mongodb === 'up' ? 'text-emerald-400' : 'text-rose-400'}>
            {health.mongodb}
          </span>
        </div>
        <div className="flex items-center justify-between rounded border border-white/[0.06] bg-[#141417] px-2 py-1">
          <span className="text-zinc-400">redis</span>
          <span className={health.redis === 'up' ? 'text-emerald-400' : 'text-rose-400'}>
            {health.redis}
          </span>
        </div>
      </div>
    </div>
  );
}
