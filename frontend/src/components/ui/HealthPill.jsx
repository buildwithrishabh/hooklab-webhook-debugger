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
        className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-400"
      >
        <span className={`w-1.5 h-1.5 rounded-full ${dotCls}`} />
        <span>{isReady ? 'API Ready' : isChecking ? 'Checking' : 'Degraded'}</span>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[#1e2736] bg-[#0a0d14] p-2.5 text-[11px] font-mono">
      <div className="flex items-center justify-between">
        <span className="text-slate-400">System</span>
        <span className={`inline-flex items-center gap-1.5 ${isReady ? 'text-emerald-300' : isChecking ? 'text-amber-300' : 'text-rose-300'}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${dotCls}`} />
          {health.status}
        </span>
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-[10px] text-slate-500">
        <div className="flex items-center justify-between rounded bg-[#111722] px-1.5 py-0.5">
          <span>mongo</span>
          <span className={health.mongodb === 'up' ? 'text-emerald-400' : 'text-slate-400'}>{health.mongodb}</span>
        </div>
        <div className="flex items-center justify-between rounded bg-[#111722] px-1.5 py-0.5">
          <span>redis</span>
          <span className={health.redis === 'up' ? 'text-emerald-400' : 'text-slate-400'}>{health.redis}</span>
        </div>
      </div>
    </div>
  );
}
