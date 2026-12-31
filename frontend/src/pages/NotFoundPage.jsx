import { Link } from 'react-router-dom';
import { ArrowLeft, Home, Terminal, Webhook } from 'lucide-react';
import { Button } from '../components/ui/Button.jsx';

export function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#09090b] text-[#f4f4f5]">
      <header className="h-14 border-b border-white/[0.08] px-6 flex items-center">
        <Link to="/" className="flex items-center gap-2 text-[#f4f4f5] hover:opacity-90 transition-opacity">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#eab308]/15 border border-[#eab308]/30">
            <Webhook className="w-3.5 h-3.5 text-[#eab308]" strokeWidth={2.2} />
          </span>
          <span className="font-mono text-[13.5px] font-semibold tracking-tight">hooklab</span>
        </Link>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center hero-grid">
        <div className="w-full max-w-md rounded-xl border border-white/[0.08] bg-[#141417]/95 p-8 shadow-2xl">
          <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/[0.1] bg-[#0f0f11] text-zinc-300">
            <Terminal className="w-5 h-5" />
          </div>

          <p className="mt-5 font-mono text-5xl font-semibold tracking-tight text-zinc-100 tabular-nums">
            404
          </p>
          <p className="mt-2 font-mono text-[11.5px] text-rose-400">
            HTTP 404 · ROUTE_NOT_FOUND
          </p>
          <h1 className="mt-4 text-lg font-semibold text-zinc-100">Page not found</h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-400">
            The route you requested doesn&apos;t exist in HookLab or may have been moved.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <Link to="/dashboard">
              <Button variant="primary" size="md">
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Endpoints
              </Button>
            </Link>
            <Link to="/">
              <Button variant="secondary" size="md">
                <Home className="w-3.5 h-3.5" />
                Go to Home
              </Button>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
