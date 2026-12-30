import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  GitCompare,
  Lock,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Webhook,
  Zap,
} from 'lucide-react';
import { HealthPill } from '../components/ui/HealthPill.jsx';
import { Button } from '../components/ui/Button.jsx';
import { CopyButton } from '../components/ui/CopyButton.jsx';

const SAMPLE_CURL = `curl -X POST "https://your-hooklab/hooks/ep_9x2k7m4q8p" \\
  -H "Content-Type: application/json" \\
  -H "x-webhook-signature: sha256=a84f…92c1" \\
  -d '{"event":"payment.succeeded","data":{"amount":4900,"currency":"usd"}}'`;

const PREVIEW_TABS = [
  { id: 'payload', label: 'Payload' },
  { id: 'headers', label: 'Headers' },
  { id: 'diff', label: 'Diff' },
  { id: 'timeline', label: 'Timeline' },
];

const FEATURES = [
  {
    icon: Zap,
    title: 'Real-time WebSocket Stream',
    description:
      'Events push straight to your open inspector via authenticated Socket.IO rooms the millisecond they arrive.',
    meta: '/ws · endpoint rooms',
  },
  {
    icon: ShieldCheck,
    title: 'HMAC-SHA256 Verification',
    description:
      'Secrets are encrypted at rest, shown once on creation, and verified per request. Invalid signatures are still captured for debugging.',
    meta: 'AES-256 + rotate',
  },
  {
    icon: CheckCircle2,
    title: 'JSON Schema Validation',
    description:
      'Define dot-path rules for required fields, types, and allowed enums. Spot malformed provider payloads immediately.',
    meta: 'up to 50 rules/endpoint',
  },
  {
    icon: GitCompare,
    title: 'Structural Payload Diff',
    description:
      'Compare any two captured events side-by-side to see exact added, removed, and modified keys in both headers and body.',
    meta: 'headers + JSON body',
  },
  {
    icon: RotateCcw,
    title: 'Idempotent Replay Queue',
    description:
      'Replay single events or batch-retry failed deliveries with BullMQ, exponential backoff, and Idempotency-Key protection.',
    meta: 'max 3 attempts',
  },
  {
    icon: Lock,
    title: 'SSRF-Guarded Forwarding',
    description:
      'Destination URLs are validated before replay to block private network abuse, with configurable per-endpoint retention TTLs.',
    meta: '1–90 day retention',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Create an endpoint',
    description:
      'Generate a unique /hooks/:slug URL with optional HMAC verification, replay target URL, and JSON validation rules.',
  },
  {
    step: '02',
    title: 'Inspect live traffic',
    description:
      'Point Stripe, GitHub, Razorpay, or curl at your URL. Raw bytes, parsed JSON, headers, and verification status stream in live.',
  },
  {
    step: '03',
    title: 'Diff and replay',
    description:
      'Compare retries, fix your handler bug, and queue an idempotent replay to your staging URL with full attempt logs.',
  },
];

const STACK = [
  'Node.js + Express',
  'MongoDB + Mongoose',
  'Redis + BullMQ',
  'Socket.IO',
  'HttpOnly JWT Rotation',
  'React + Tailwind v4',
];

function InteractiveWorkbenchPreview() {
  const [tab, setTab] = useState('payload');

  return (
    <div className="rounded-xl border border-[#243044] bg-[#0b0f16] shadow-2xl shadow-black/60 overflow-hidden">
      {/* Top window bar */}
      <div className="flex items-center justify-between gap-3 border-b border-[#1e2736] bg-[#0f141e] px-4 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-[#2b374d]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#2b374d]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#2b374d]" />
          </div>
          <span className="rounded border border-emerald-500/30 bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 shrink-0">
            POST
          </span>
          <span className="font-mono text-[11px] text-slate-300 truncate">
            /hooks/ep_9x2k7m4q8p
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-live-dot" />
            Live
          </span>
          <span className="font-mono text-[11px] text-emerald-300 tabular-nums">200 OK</span>
        </div>
      </div>

      {/* Body split */}
      <div className="grid md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[#1e2736]">
        {/* Mini stream list */}
        <div className="md:col-span-4 bg-[#090c12] p-2 space-y-1">
          {[
            { id: '7a91c04f', method: 'POST', sig: 'valid', size: '214 B', time: '2s ago', active: true },
            { id: '5e12b88d', method: 'POST', sig: 'invalid', sigBad: true, size: '198 B', time: '14s ago', active: false },
            { id: '3c04f11a', method: 'PATCH', sig: 'valid', size: '142 B', time: '1m ago', active: false },
          ].map((item) => (
            <div
              key={item.id}
              className={`rounded-lg px-2.5 py-2 border text-[11px] font-mono ${
                item.active
                  ? 'border-emerald-500/35 bg-emerald-500/[0.08]'
                  : 'border-transparent hover:bg-[#111722]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={item.method === 'PATCH' ? 'text-violet-300 font-semibold' : 'text-emerald-300 font-semibold'}>
                  {item.method}
                </span>
                <span className="text-slate-400">#{item.id}</span>
                <span className="text-slate-500 ml-auto tabular-nums">{item.time}</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px]">
                <span className={item.sigBad ? 'text-rose-300' : 'text-emerald-300/90'}>
                  sig: {item.sig}
                </span>
                <span className="text-slate-500 tabular-nums">{item.size}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Interactive detail pane */}
        <div className="md:col-span-8 flex flex-col bg-[#0b0f16]">
          <div className="flex items-center gap-1 border-b border-[#1e2736] bg-[#0d1118] px-3 py-1.5 overflow-x-auto">
            {PREVIEW_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded px-2.5 py-1 font-mono text-[11px] transition-colors whitespace-nowrap ${
                  tab === t.id
                    ? 'bg-[#1a2436] text-white'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#111722]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-4 font-mono text-xs leading-relaxed min-h-[13.5rem] overflow-x-auto">
            {tab === 'payload' && (
              <pre className="text-slate-300">
{`{
  `}<span className="text-sky-300">"event"</span>{`: `}<span className="text-emerald-300">"invoice.payment_succeeded"</span>{`,
  `}<span className="text-sky-300">"id"</span>{`: `}<span className="text-emerald-300">"evt_01J9K7M2P8XQ"</span>{`,
  `}<span className="text-sky-300">"data"</span>{`: {
    `}<span className="text-sky-300">"customer"</span>{`: `}<span className="text-emerald-300">"cus_dev_4921"</span>{`,
    `}<span className="text-sky-300">"amount_paid"</span>{`: `}<span className="text-amber-300">4900</span>{`,
    `}<span className="text-sky-300">"currency"</span>{`: `}<span className="text-emerald-300">"usd"</span>{`,
    `}<span className="text-sky-300">"attempt"</span>{`: `}<span className="text-amber-300">1</span>{`
  }
}`}
              </pre>
            )}

            {tab === 'headers' && (
              <div className="space-y-1.5 text-[11px]">
                {[
                  ['content-type', 'application/json'],
                  ['x-webhook-signature', 'sha256=a84f9e2c11d0…92c1 (verified)'],
                  ['x-request-id', 'req_01j9k7m2p8xq4'],
                  ['user-agent', 'Stripe/1.0 (+https://stripe.com/docs/webhooks)'],
                  ['content-length', '214'],
                ].map(([k, v]) => (
                  <div key={k} className="grid grid-cols-12 gap-2 py-1 border-b border-[#1e2736] last:border-0">
                    <span className="col-span-5 text-sky-300 truncate">{k}</span>
                    <span className="col-span-7 text-slate-200 break-all">{v}</span>
                  </div>
                ))}
              </div>
            )}

            {tab === 'diff' && (
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-start gap-2 rounded bg-emerald-500/[0.08] px-2.5 py-1.5 text-emerald-300">
                  <span className="font-bold">+</span>
                  <span>data.retry_reason: "network_timeout"</span>
                </div>
                <div className="flex items-start gap-2 rounded bg-amber-500/[0.07] px-2.5 py-1.5 text-amber-200">
                  <span className="font-bold">~</span>
                  <span>data.attempt: 1 → 2</span>
                </div>
                <div className="flex items-start gap-2 rounded bg-rose-500/[0.08] px-2.5 py-1.5 text-rose-300">
                  <span className="font-bold">-</span>
                  <span>data.temp_token: "tok_abc123"</span>
                </div>
              </div>
            )}

            {tab === 'timeline' && (
              <ol className="space-y-2.5 border-l border-[#2b374d] ml-1.5 pl-4 text-[11px]">
                <li className="relative">
                  <span className="absolute -left-[21px] top-1 w-2 h-2 rounded-full bg-emerald-400" />
                  <p className="text-emerald-300 font-semibold">received · 00 ms</p>
                  <p className="text-slate-400">HMAC valid · 3/3 validation rules passed</p>
                </li>
                <li className="relative">
                  <span className="absolute -left-[21px] top-1 w-2 h-2 rounded-full bg-sky-400" />
                  <p className="text-sky-300 font-semibold">inspected · +2.4 s</p>
                  <p className="text-slate-400">Viewed in workbench via WebSocket stream</p>
                </li>
                <li className="relative">
                  <span className="absolute -left-[21px] top-1 w-2 h-2 rounded-full bg-amber-400" />
                  <p className="text-amber-300 font-semibold">replay_succeeded · +4.1 s</p>
                  <p className="text-slate-400">HTTP 200 · 38 ms → staging.example.com</p>
                </li>
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function HomePage() {
  return (
    <div className="min-h-screen bg-[#090c12] text-[#e6ecf5] flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#1e2736] bg-[#090c12]/85 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 text-white font-semibold shrink-0">
            <div className="flex h-7 w-7 items-center justify-center rounded-md border border-emerald-500/40 bg-emerald-500/12 text-emerald-400">
              <Webhook className="w-4 h-4" />
            </div>
            <span className="font-mono text-sm font-semibold tracking-tight">HookLab</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-400" aria-label="Primary">
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#workflow" className="hover:text-white transition-colors">
              How it works
            </a>
            <a href="#stack" className="hover:text-white transition-colors">
              Architecture
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:block mr-1">
              <HealthPill compact />
            </div>
            <Link to="/login">
              <Button variant="ghost" size="sm">
                Sign in
              </Button>
            </Link>
            <Link to="/register">
              <Button variant="primary" size="sm">
                Get started
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative border-b border-[#1e2736] overflow-hidden">
          <div
            className="absolute inset-0 opacity-[0.035] pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }}
            aria-hidden="true"
          />

          <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-14 pb-16 sm:pt-20 sm:pb-24 space-y-12">
            <div className="max-w-3xl space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#2b374d] bg-[#0d1118] px-3 py-1 font-mono text-[11px] text-slate-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                Open webhook debugger for backend teams
              </div>

              <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-white leading-[1.12]">
                Inspect, validate, and replay webhooks without the guesswork.
              </h1>

              <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-2xl">
                Stop squinting at raw server logs. HookLab captures incoming webhooks in real time, verifies HMAC-SHA256 signatures, checks JSON rules, diffs retries, and replays failed deliveries with idempotency keys.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link to="/register">
                  <Button variant="primary" size="md">
                    Start debugging
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link to="/login">
                  <Button variant="secondary" size="md">
                    <Terminal className="w-4 h-4" />
                    Sign in to workspace
                  </Button>
                </Link>
              </div>
            </div>

            <InteractiveWorkbenchPreview />
          </div>
        </section>

        {/* Quick cURL strip */}
        <section className="border-b border-[#1e2736] bg-[#070a0f]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 shrink-0">
              <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-400">
                Zero SDK required
              </p>
              <p className="text-sm font-medium text-white">
                Send any HTTP method directly to your endpoint URL.
              </p>
            </div>
            <div className="flex items-start gap-2 rounded-lg border border-[#1e2736] bg-[#0b0f16] p-3 overflow-x-auto max-w-full">
              <pre className="font-mono text-[11px] leading-relaxed text-slate-300 whitespace-pre">
                {SAMPLE_CURL}
              </pre>
              <CopyButton value={SAMPLE_CURL} size="xs" successMessage="Sample cURL copied" className="shrink-0" />
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="border-b border-[#1e2736] py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-400">
                Capabilities
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-semibold text-white tracking-tight">
                Built around how developers actually debug webhooks.
              </h2>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {FEATURES.map((f) => {
                const Icon = f.icon;
                return (
                  <div
                    key={f.title}
                    className="rounded-xl border border-[#1e2736] bg-[#0d1118] p-5 flex flex-col justify-between gap-4 hover:border-[#2b374d] transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="flex h-8 w-8 items-center justify-center rounded-md border border-[#2b374d] bg-[#111722] text-emerald-400">
                        <Icon className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-semibold text-white">{f.title}</h3>
                      <p className="text-xs leading-relaxed text-slate-400">{f.description}</p>
                    </div>
                    <p className="font-mono text-[10px] text-slate-500 pt-2 border-t border-[#1e2736]">
                      {f.meta}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Workflow */}
        <section id="workflow" className="border-b border-[#1e2736] bg-[#070a0f] py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-400">
                Workflow
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-semibold text-white tracking-tight">
                From broken webhook to verified replay in three steps.
              </h2>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              {WORKFLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-xl border border-[#1e2736] bg-[#0b0f16] p-5 space-y-2.5"
                >
                  <span className="font-mono text-xs font-semibold text-emerald-400">
                    {item.step}
                  </span>
                  <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-400">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Architecture strip */}
        <section id="stack" className="border-b border-[#1e2736] py-12">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
                Production-grade stack
              </p>
              <p className="mt-1 text-sm text-slate-300">
                Built with battle-tested primitives — no black boxes.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {STACK.map((tech) => (
                <span
                  key={tech}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#1e2736] bg-[#0d1118] px-2.5 py-1 font-mono text-[11px] text-slate-300"
                >
                  <Check className="w-3 h-3 text-emerald-400" />
                  {tech}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <div className="rounded-2xl border border-[#243044] bg-[#0d1118] p-8 sm:p-10 text-center space-y-5">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/12 text-emerald-400">
                <Activity className="w-5 h-5" />
              </div>
              <h2 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
                Ready to inspect your next webhook?
              </h2>
              <p className="mx-auto max-w-lg text-xs sm:text-sm text-slate-400">
                Create an account, generate your first capture endpoint, and watch live payloads stream in under a minute.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Link to="/register">
                  <Button variant="primary" size="md">
                    Create free account
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link to="/login">
                  <Button variant="secondary" size="md">
                    Sign in
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#1e2736] bg-[#070a0f]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2 font-mono">
            <Webhook className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-slate-300">HookLab</span>
            <span>·</span>
            <span>Webhook Debugger & Replay Platform</span>
          </div>
          <div className="flex items-center gap-4 font-mono text-[11px]">
            <Link to="/login" className="hover:text-slate-200 transition-colors">
              Sign in
            </Link>
            <Link to="/register" className="hover:text-slate-200 transition-colors">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
