import { useEffect, useState } from 'react';

function StatusBadge({ label, status }) {
  const styles =
    status === 'up' || status === 'ready'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
      : status === 'checking'
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        : 'bg-rose-500/15 text-rose-300 border-rose-500/30';

  return (
    <div className={`rounded-lg border px-3 py-2 text-sm font-medium ${styles}`}>
      <span className="text-slate-400 mr-2">{label}:</span>
      <span className="uppercase">{status}</span>
    </div>
  );
}

export default function App() {
  const [health, setHealth] = useState({
    overall: 'checking',
    mongodb: 'checking',
    redis: 'checking',
  });

  useEffect(() => {
    let active = true;

    fetch('/health/ready')
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        setHealth({
          overall: body?.data?.status ?? 'down',
          mongodb: body?.data?.checks?.mongodb?.status ?? 'down',
          redis: body?.data?.checks?.redis?.status ?? 'down',
        });
      })
      .catch(() => {
        if (!active) return;
        setHealth({
          overall: 'unreachable',
          mongodb: 'unknown',
          redis: 'unknown',
        });
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <section className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-xl">
        <div className="mb-6">
          <span className="inline-block rounded-full bg-indigo-500/15 border border-indigo-500/30 px-3 py-1 text-xs font-semibold text-indigo-300">
            Phase 0 — Foundation
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-white">
            HookLab
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Webhook debugging, inspection, validation, comparison, and replay
            platform.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <StatusBadge label="API" status={health.overall} />
          <StatusBadge label="MongoDB" status={health.mongodb} />
          <StatusBadge label="Redis" status={health.redis} />
        </div>
      </section>
    </main>
  );
}
