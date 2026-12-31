import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Copy, RotateCcw, Search, Webhook } from 'lucide-react';
import { useToast } from '../context/ToastContext.jsx';

const QUICK_CURL = `curl -X POST https://api.hooklab.dev/hooks/ep_9x2k7m4q8p \\
  -H "Content-Type: application/json" \\
  -H "x-hub-signature-256: sha256=8f4e2a...d19c" \\
  -d '{"type":"invoice.paid","amount":4900,"currency":"usd"}'`;

const DEMO_EVENTS = [
  {
    id: 'evt_7a91c04f',
    method: 'POST',
    path: '/hooks/ep_stripe_prod',
    status: 200,
    sigStatus: 'valid',
    sigOk: true,
    valStatus: '3/3 rules',
    valOk: true,
    bytes: '214 B',
    latency: '11 ms',
    time: '14:22:08.412',
    headers: [
      ['content-type', 'application/json; charset=utf-8'],
      ['x-hub-signature-256', 'sha256=8f4e2a91c7b0e3f21a4d…d19c'],
      ['x-request-id', 'req_01j9k7m2p8xq4'],
      ['user-agent', 'Stripe/1.0 (+https://stripe.com/docs/webhooks)'],
      ['content-length', '214'],
    ],
    payload: [
      { type: 'brace', text: '{' },
      { type: 'kv', indent: 2, k: '"type"', v: '"invoice.paid"', vCls: 'text-[#FDE047]' },
      { type: 'kv', indent: 2, k: '"id"', v: '"evt_01j9k7m2p8xq"', vCls: 'text-[#FDE047]' },
      { type: 'kv', indent: 2, k: '"created"', v: '1735568528', vCls: 'text-[#fcd34d]' },
      { type: 'objStart', indent: 2, k: '"data"' },
      { type: 'kv', indent: 4, k: '"customer"', v: '"cus_9f2a1d"', vCls: 'text-[#FDE047]' },
      { type: 'kv', indent: 4, k: '"amount_paid"', v: '4900', vCls: 'text-[#fcd34d]' },
      { type: 'kv', indent: 4, k: '"currency"', v: '"usd"', vCls: 'text-[#FDE047]', comma: false },
      { type: 'brace', indent: 2, text: '}' },
      { type: 'brace', text: '}' },
    ],
    diff: [
      { kind: 'ctx', text: '  "data": {' },
      { kind: 'rem', text: '-   "attempt": 1,' },
      { kind: 'add', text: '+   "attempt": 2,' },
      { kind: 'add', text: '+   "retry_reason": "upstream_502",' },
      { kind: 'rem', text: '-   "temp_token": "tok_88a1c"' },
      { kind: 'ctx', text: '  }' },
    ],
    timeline: [
      { ts: '14:22:08.412', stage: 'received', detail: '214 B captured · raw body persisted before parsing' },
      { ts: '14:22:08.415', stage: 'verified', detail: 'HMAC-SHA256 matched x-hub-signature-256' },
      { ts: '14:22:08.417', stage: 'validated', detail: '3/3 dot-path schema rules passed' },
      { ts: '14:22:08.423', stage: 'streamed', detail: 'Pushed to room endpoint:66f1… over /ws (11 ms)' },
    ],
  },
  {
    id: 'evt_5e12b88d',
    method: 'POST',
    path: '/hooks/ep_github_ci',
    status: 200,
    sigStatus: 'invalid',
    sigOk: false,
    valStatus: '1 error',
    valOk: false,
    bytes: '198 B',
    latency: '9 ms',
    time: '14:21:54.109',
    headers: [
      ['content-type', 'application/json'],
      ['x-hub-signature-256', 'sha256=deadbeef0041…8a21'],
      ['x-github-event', 'workflow_run'],
      ['user-agent', 'GitHub-Hookshot/7f31b2'],
      ['content-length', '198'],
    ],
    payload: [
      { type: 'brace', text: '{' },
      { type: 'kv', indent: 2, k: '"action"', v: '"completed"', vCls: 'text-[#FDE047]' },
      { type: 'kv', indent: 2, k: '"conclusion"', v: '"failure"', vCls: 'text-[#fca5a5]' },
      { type: 'objStart', indent: 2, k: '"repository"' },
      { type: 'kv', indent: 4, k: '"full_name"', v: '"acme/payments-api"', vCls: 'text-[#FDE047]' },
      { type: 'kv', indent: 4, k: '"default_branch"', v: '"main"', vCls: 'text-[#FDE047]', comma: false },
      { type: 'brace', indent: 2, text: '}' },
      { type: 'brace', text: '}' },
    ],
    diff: [
      { kind: 'ctx', text: '  "conclusion": ' },
      { kind: 'rem', text: '-   "success"' },
      { kind: 'add', text: '+   "failure"' },
      { kind: 'add', text: '+ "failed_step": "integration-tests"' },
    ],
    timeline: [
      { ts: '14:21:54.109', stage: 'received', detail: '198 B captured (invalid signature still stored)' },
      { ts: '14:21:54.112', stage: 'verified', detail: 'HMAC mismatch against active secret (hint …9f3a)' },
      { ts: '14:21:54.114', stage: 'validated', detail: 'Rule failed: workflow_run.id is required' },
      { ts: '14:21:54.118', stage: 'streamed', detail: 'Pushed to room endpoint:66f2… over /ws (9 ms)' },
    ],
  },
  {
    id: 'evt_3c04f11a',
    method: 'PATCH',
    path: '/hooks/ep_billing_sub',
    status: 200,
    sigStatus: 'valid',
    sigOk: true,
    valStatus: '2/2 rules',
    valOk: true,
    bytes: '142 B',
    latency: '7 ms',
    time: '14:21:11.884',
    headers: [
      ['content-type', 'application/json'],
      ['x-hub-signature-256', 'sha256=3c92b0aa14fe…420b'],
      ['x-request-id', 'req_01j9k7j9a01m2'],
      ['content-length', '142'],
    ],
    payload: [
      { type: 'brace', text: '{' },
      { type: 'kv', indent: 2, k: '"type"', v: '"subscription.updated"', vCls: 'text-[#FDE047]' },
      { type: 'kv', indent: 2, k: '"plan"', v: '"pro_annual"', vCls: 'text-[#FDE047]' },
      { type: 'kv', indent: 2, k: '"seats"', v: '12', vCls: 'text-[#fcd34d]' },
      { type: 'kv', indent: 2, k: '"active"', v: 'true', vCls: 'text-[#c4b5fd]', comma: false },
      { type: 'brace', text: '}' },
    ],
    diff: [
      { kind: 'ctx', text: '  "subscription": {' },
      { kind: 'rem', text: '-   "seats": 8,' },
      { kind: 'add', text: '+   "seats": 12,' },
      { kind: 'ctx', text: '    "active": true' },
      { kind: 'ctx', text: '  }' },
    ],
    timeline: [
      { ts: '14:21:11.884', stage: 'received', detail: '142 B captured · raw body persisted' },
      { ts: '14:21:11.886', stage: 'verified', detail: 'HMAC-SHA256 matched x-hub-signature-256' },
      { ts: '14:21:11.888', stage: 'validated', detail: '2/2 dot-path schema rules passed' },
      { ts: '14:21:11.891', stage: 'streamed', detail: 'Pushed to room endpoint:66f3… over /ws (7 ms)' },
    ],
  },
];

const CAPABILITIES = [
  {
    index: '01',
    title: 'Verify Signature (HMAC-SHA256)',
    description:
      'HookLab checks each incoming request using the exact raw body before parsing JSON. Your secret is encrypted at rest and shown once when created or rotated. Requests with bad signatures are still saved so you can inspect them.',
    spec: 'header: x-webhook-signature / custom · max size: 1 MB',
    artifactTitle: 'verify.log',
    artifact: (
      <div className="font-mono text-[11.5px] leading-[1.7] text-zinc-400">
        <div><span className="text-zinc-500">algorithm</span>   hmac-sha256 (timingSafeEqual)</div>
        <div><span className="text-zinc-500">header</span>      x-hub-signature-256</div>
        <div><span className="text-zinc-500">secret_hint</span> …9f3a (AES-256-GCM encrypted)</div>
        <div className="mt-2 border-t border-white/[0.08] pt-2 text-zinc-200">
          <span className="text-emerald-400 font-semibold">PASS</span> signature digest matches raw payload (214 B)
        </div>
      </div>
    ),
  },
  {
    index: '02',
    title: 'Check Webhook Data',
    description:
      'Add up to 50 rules per endpoint to check required fields, value types, and allowed values. Events that fail a check are clearly flagged without dropping the webhook.',
    spec: 'types: string · number · boolean · object · array',
    artifactTitle: 'validation_errors.json',
    artifact: (
      <pre className="font-mono text-[11.5px] leading-[1.7] text-[#D1D5DB] overflow-x-auto">
{`[
  {
    `}<span className="text-[#93C5FD]">"field"</span>{`: `}<span className="text-[#FDE047]">"data.amount"</span>{`,
    `}<span className="text-[#93C5FD]">"message"</span>{`: `}<span className="text-[#FCA5A5]">"Expected number, received string"</span>{`
  }
]`}
      </pre>
    ),
  },
  {
    index: '03',
    title: 'Compare Payloads',
    description:
      'Pick any two events to see exactly what changed in the headers and JSON body. Quickly spot retries, changed values, or missing fields without leaving HookLab.',
    spec: 'GET /api/v1/endpoints/:id/events/compare?leftId=&rightId=',
    artifactTitle: 'compare.diff',
    artifact: (
      <div className="font-mono text-[11.5px] leading-[1.75]">
        <div className="px-2 bg-[#EF4444]/10 text-[#FCA5A5]">- headers.x-retry-count: "0"</div>
        <div className="px-2 bg-[#EAB308]/10 text-[#FDE047]">+ headers.x-retry-count: "1"</div>
        <div className="px-2 text-[#A1A8B3]">  body.data.currency: "usd"</div>
        <div className="px-2 bg-[#EF4444]/10 text-[#FCA5A5]">- body.data.amount: 1000</div>
        <div className="px-2 bg-[#EAB308]/10 text-[#FDE047]">+ body.data.amount: 1500</div>
      </div>
    ),
  },
  {
    index: '04',
    title: 'Safe Replay & Automatic Retries',
    description:
      'Resend one event or retry up to 25 failed deliveries at once. Each replay supports an Idempotency-Key so you do not send duplicates, blocks private network URLs, and retries up to 3 times if your server fails.',
    spec: 'max 3 tries · keep events 1–90 days',
    artifactTitle: 'delivery.attempts',
    artifact: (
      <div className="font-mono text-[11.5px] leading-[1.7] text-zinc-400">
        <div><span className="text-zinc-500">#1</span>  <span className="text-rose-400">502</span>  412 ms  backoff 2s</div>
        <div><span className="text-zinc-500">#2</span>  <span className="text-rose-400">502</span>  389 ms  backoff 4s</div>
        <div><span className="text-zinc-500">#3</span>  <span className="text-emerald-400">200</span>   38 ms  succeeded</div>
        <div className="mt-2 border-t border-white/[0.08] pt-2 text-zinc-500">
          key: replay-7a91c0-1735568528
        </div>
      </div>
    ),
  },
];

const PIPELINE_STEPS = [
  {
    code: '01. Create Endpoint',
    cmd: 'POST /api/v1/endpoints',
    detail: 'Get a unique webhook URL and a signing secret (shown once).',
  },
  {
    code: '02. Capture & Check',
    cmd: 'WS /ws · endpoint:join',
    detail: 'Requests are saved, checked for valid signature and data rules, and shown live.',
  },
  {
    code: '03. Compare & Replay',
    cmd: 'POST /api/v1/events/:id/replays',
    detail: 'Compare two events, fix your code, and resend safely with one click.',
  },
];

const STACK = ['Node.js', 'Express', 'MongoDB', 'Redis + BullMQ', 'Socket.IO', 'React'];

function SmallCopyBtn({ value, label = 'Copy' }) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success('Copied to clipboard', { duration: 1600 });
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Clipboard access denied');
    }
  }

  return (
    <button
      type="button"
      onClick={onCopy}
      className="inline-flex items-center gap-1.5 rounded border border-[#22252B] bg-[#0B0C0E] px-2 py-1 font-mono text-[11px] text-[#A1A8B3] hover:border-[#32363F] hover:text-[#F2F4F8] transition-colors"
    >
      {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

export function HomePage() {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [activeTab, setActiveTab] = useState('body');
  const [previewFilter, setPreviewFilter] = useState('');
  const [replayState, setReplayState] = useState('idle'); // idle | sending | done
  const activeEvent = DEMO_EVENTS[selectedIdx];

  const visibleEvents = DEMO_EVENTS.map((ev, idx) => ({ ev, idx })).filter(({ ev }) => {
    const q = previewFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      ev.id.toLowerCase().includes(q) ||
      ev.path.toLowerCase().includes(q) ||
      ev.method.toLowerCase().includes(q)
    );
  });

  function handleDemoReplay() {
    if (replayState === 'sending') return;
    setReplayState('sending');
    setTimeout(() => {
      setReplayState('done');
      setTimeout(() => setReplayState('idle'), 2200);
    }, 500);
  }

  return (
    <div
      className="min-h-screen bg-[#0B0C0E] text-[#F2F4F8] flex flex-col"
      style={{ fontFamily: '"Inter", "IBM Plex Sans", -apple-system, BlinkMacSystemFont, sans-serif' }}
    >
      {/* Top Bar — subtle translucent backdrop blur */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090b]/85 backdrop-blur-md">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-2 text-[#F2F4F8] shrink-0">
              <Webhook className="w-4 h-4 text-[#EAB308]" strokeWidth={2.2} />
              <span className="font-mono text-[13px] font-semibold tracking-tight">hooklab</span>
            </Link>
            <nav className="hidden md:flex items-center gap-6 text-[13px] text-[#A1A8B3]" aria-label="Primary">
              <a href="#inspector" className="hover:text-[#F2F4F8] transition-colors">
                Inspector
              </a>
              <a href="#capabilities" className="hover:text-[#F2F4F8] transition-colors">
                Capabilities
              </a>
              <a href="#workflow" className="hover:text-[#F2F4F8] transition-colors">
                Workflow
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <Link
              to="/login"
              className="text-[13px] text-[#A1A8B3] hover:text-[#F2F4F8] transition-colors"
            >
              Sign in
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center justify-center rounded-md bg-[#EAB308] hover:bg-[#FACC15] active:translate-y-px px-3.5 py-1.5 text-[13px] font-semibold text-[#0B0C0E] shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-all duration-150"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero — tight 2-column asymmetric split with subtle structural grid */}
        <section className="relative border-b border-white/[0.08] hero-grid overflow-x-clip">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[360px] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(234,179,8,0.06),transparent_70%)]"
          />
          <div className="relative mx-auto max-w-[1200px] px-4 sm:px-6 pt-12 pb-10 sm:pt-16 sm:pb-12">
            <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-end">
              <div className="lg:col-span-7 space-y-4">
                <h1 className="text-[2rem] sm:text-[2.85rem] font-semibold tracking-[-0.03em] leading-[1.08] text-[#F2F4F8]">
                  See, check, and resend your webhooks.
                </h1>
                <p className="text-[15px] leading-[1.6] text-[#A1A8B3] max-w-[540px]">
                  HookLab gives you a URL to catch incoming webhooks in real time. Inspect headers and JSON payloads (up to 1&nbsp;MB), verify signatures, compare retries, and resend failed events safely.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link
                    to="/register"
                    className="group inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#EAB308] hover:bg-[#FACC15] active:translate-y-px px-5 text-[13.5px] font-semibold tracking-[-0.01em] text-[#0B0C0E] border border-[#EAB308] hover:border-[#FDE047] shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EAB308]"
                  >
                    <span>Create workspace</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex h-10 items-center justify-center rounded-md border border-[#2C3038] bg-[#111317] hover:bg-[#181B21] hover:border-[#3E4450] active:translate-y-px px-5 text-[13.5px] font-medium tracking-[-0.01em] text-[#E6E9EF] hover:text-white transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EAB308]"
                  >
                    Sign in
                  </Link>
                </div>
              </div>

              {/* Compact right-aligned CLI trigger */}
              <div className="lg:col-span-5 rounded border border-[#22252B] bg-[#111317] overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#22252B] px-3 py-2">
                  <span className="font-mono text-[11px] text-[#7E8694]">send test event</span>
                  <SmallCopyBtn value={QUICK_CURL} />
                </div>
                <pre className="p-3 font-mono text-[11px] leading-[1.6] text-[#D1D5DB] overflow-x-auto">
                  {QUICK_CURL}
                </pre>
                <div className="border-t border-white/[0.08] bg-[#09090b] px-3 py-1.5 font-mono text-[11px] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    200 OK
                  </span>
                  <span className="text-zinc-500 truncate">{`{"received":true,"eventId":"evt_7a91c04f"}`}</span>
                </div>
              </div>
            </div>

            {/* Interactive 3-Pane HookLab App Window */}
            <div
              id="inspector"
              className="mt-10 rounded-lg border border-[#262A33] bg-[#0E1014] overflow-hidden shadow-[0_28px_70px_-24px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.04)]"
            >
              {/* App Window Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#22252B] bg-[#0B0C0E] px-3.5 py-2.5">
                <div className="flex items-center gap-3 min-w-0 font-mono text-[11px]">
                  <div className="hidden sm:flex items-center gap-1.5 shrink-0" aria-hidden="true">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#262A33]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#262A33]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#262A33]" />
                  </div>
                  <span className="hidden sm:inline text-[#262A33]">|</span>
                  <span className="inline-flex items-center gap-1.5 text-emerald-400 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-live-dot" />
                    live
                  </span>
                  <span className="text-[#7E8694] truncate">
                    hooklab / <span className="text-[#E6E9EF]">{activeEvent.path.replace('/hooks/ep_', '')}</span>
                  </span>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {replayState === 'done' && (
                    <span className="font-mono text-[10.5px] text-[#FACC15] tabular-nums">
                      Resent · 200 OK (38 ms)
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleDemoReplay}
                    className="inline-flex items-center gap-1.5 rounded border border-[#2C3038] bg-[#14171C] hover:bg-[#1C2028] hover:border-[#3E4450] px-2.5 py-1 font-mono text-[11px] text-[#E6E9EF] transition-colors"
                  >
                    <RotateCcw className={`w-3 h-3 ${replayState === 'sending' ? 'animate-spin text-[#EAB308]' : 'text-[#A1A8B3]'}`} />
                    <span>{replayState === 'sending' ? 'Sending…' : 'Replay'}</span>
                  </button>
                </div>
              </div>

              {/* 3-Pane Workspace Body */}
              <div className="grid lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#22252B]">
                {/* Pane 1: Mini Workspace Sidebar */}
                <aside className="hidden lg:flex lg:col-span-2 flex-col justify-between bg-[#0B0C0E] p-2.5">
                  <div className="space-y-4">
                    <div>
                      <p className="px-2 pb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#6B7280]">
                        Endpoints
                      </p>
                      <div className="space-y-0.5">
                        {[
                          { label: 'stripe_prod', idx: 0, ok: true },
                          { label: 'github_ci', idx: 1, ok: false },
                          { label: 'billing_sub', idx: 2, ok: true },
                        ].map((ep) => {
                          const isCurrent = selectedIdx === ep.idx;
                          return (
                            <button
                              key={ep.label}
                              type="button"
                              onClick={() => {
                                setSelectedIdx(ep.idx);
                                setReplayState('idle');
                              }}
                              className={`w-full flex items-center justify-between gap-2 rounded px-2 py-1.5 text-left font-mono text-[11px] transition-colors ${
                                isCurrent
                                  ? 'bg-[#16181D] text-[#F2F4F8]'
                                  : 'text-[#8B93A1] hover:bg-[#111317] hover:text-[#D1D5DB]'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5 truncate">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    ep.ok ? 'bg-emerald-400' : 'bg-rose-400'
                                  }`}
                                />
                                <span className="truncate">{ep.label}</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-[#22252B] pt-2.5 px-2 space-y-1 font-mono text-[10px] text-[#7E8694] tabular-nums">
                    <div className="flex justify-between">
                      <span>24h events</span>
                      <span className="text-[#D1D5DB]">1,482</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Avg latency</span>
                      <span className="text-emerald-400">11 ms</span>
                    </div>
                  </div>
                </aside>

                {/* Pane 2: Event Stream */}
                <div className="lg:col-span-4 bg-[#0D0F12] flex flex-col">
                  <div className="flex items-center gap-2 border-b border-[#22252B] px-3 py-2">
                    <Search className="w-3 h-3 text-[#6B7280] shrink-0" />
                    <input
                      type="text"
                      value={previewFilter}
                      onChange={(e) => setPreviewFilter(e.target.value)}
                      placeholder="Filter events…"
                      aria-label="Filter sample events"
                      className="w-full bg-transparent font-mono text-[11px] text-[#F2F4F8] placeholder-[#6B7280] focus:outline-none"
                    />
                    <span className="font-mono text-[10px] text-[#6B7280] tabular-nums shrink-0">
                      {visibleEvents.length}
                    </span>
                  </div>

                  <div role="listbox" aria-label="Sample captured events" className="divide-y divide-[#1D2026] flex-1">
                    {visibleEvents.length === 0 ? (
                      <p className="px-3 py-8 text-center font-mono text-[11px] text-[#6B7280]">
                        No matching events
                      </p>
                    ) : (
                      visibleEvents.map(({ ev, idx }) => {
                        const isSelected = idx === selectedIdx;
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              setSelectedIdx(idx);
                              setReplayState('idle');
                            }}
                            className={`w-full text-left px-3 py-2.5 transition-colors border-l-2 ${
                              isSelected
                                ? 'bg-[#16181D] border-l-[#EAB308]'
                                : 'hover:bg-[#12151B] border-l-transparent'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`font-semibold shrink-0 ${
                                    ev.method === 'PATCH' ? 'text-amber-300' : 'text-sky-300'
                                  }`}
                                >
                                  {ev.method}
                                </span>
                                <span className="text-[#F2F4F8] truncate">{ev.id}</span>
                              </div>
                              <span className="text-[#6B7280] tabular-nums shrink-0">{ev.time}</span>
                            </div>
                            <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[10.5px]">
                              <span className={`inline-flex items-center gap-1.5 ${ev.sigOk ? 'text-emerald-400' : 'text-rose-400'}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${ev.sigOk ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                                sig {ev.sigStatus}
                              </span>
                              <span className={ev.valOk ? 'text-[#7E8694]' : 'text-[#FCA5A5]'}>
                                {ev.bytes}
                              </span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Pane 3: Tabbed Request Inspector */}
                <div className="lg:col-span-6 flex flex-col bg-[#111317] min-w-0">
                  {/* Metadata summary row */}
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-[#22252B] bg-[#0F1115] px-4 py-2 font-mono text-[11px] tabular-nums">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={activeEvent.method === 'PATCH' ? 'text-amber-300 font-semibold' : 'text-sky-300 font-semibold'}>
                        {activeEvent.method}
                      </span>
                      <span className="text-zinc-300 truncate">{activeEvent.path}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-zinc-500">{activeEvent.latency}</span>
                      <span className="text-emerald-400 font-medium">{activeEvent.status} OK</span>
                    </div>
                  </div>

                  {/* Tab strip */}
                  <div className="flex items-center justify-between border-b border-[#22252B] px-2 overflow-x-auto">
                    <div className="flex items-center">
                      {[
                        { id: 'body', label: 'Body' },
                        { id: 'headers', label: 'Headers' },
                        { id: 'diff', label: 'Compare' },
                        { id: 'timeline', label: 'History' },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setActiveTab(t.id)}
                          className={`px-3 py-2 font-mono text-[11px] border-b transition-colors whitespace-nowrap ${
                            activeTab === t.id
                              ? 'border-[#EAB308] text-[#F2F4F8]'
                              : 'border-transparent text-[#7E8694] hover:text-[#F2F4F8]'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <span className="hidden sm:inline font-mono text-[10px] text-[#6B7280] pr-2">
                      application/json
                    </span>
                  </div>

                  {/* Content area */}
                  <div className="p-4 font-mono text-[11.5px] leading-[1.7] min-h-[15.5rem] overflow-x-auto">
                    {activeTab === 'body' && (
                      <div className="text-[#D1D5DB]">
                        {activeEvent.payload.map((line, i) => {
                          const pad = ' '.repeat(line.indent || 0);
                          return (
                            <div key={i} className="flex items-start gap-4 hover:bg-[#16181D]/70 -mx-2 px-2 rounded-sm">
                              <span className="w-4 text-right text-[10.5px] text-[#4B5563] select-none tabular-nums shrink-0">
                                {i + 1}
                              </span>
                              <span className="whitespace-pre">
                                {line.type === 'brace' && (
                                  <>
                                    {pad}
                                    {line.text}
                                  </>
                                )}
                                {line.type === 'objStart' && (
                                  <>
                                    {pad}
                                    <span className="text-[#93C5FD]">{line.k}</span>: {'{'}
                                  </>
                                )}
                                {line.type === 'kv' && (
                                  <>
                                    {pad}
                                    <span className="text-[#93C5FD]">{line.k}</span>:{' '}
                                    <span className={line.vCls}>{line.v}</span>
                                    {line.comma === false ? '' : ','}
                                  </>
                                )}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {activeTab === 'headers' && (
                      <table className="w-full text-left border-collapse text-[11.5px]">
                        <tbody>
                          {activeEvent.headers.map(([k, v]) => (
                            <tr key={k} className="border-b border-[#1D2026] last:border-0">
                              <td className="py-1.5 pr-4 text-[#93C5FD] whitespace-nowrap align-top w-[38%]">
                                {k}
                              </td>
                              <td className="py-1.5 text-[#D1D5DB] break-all">{v}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}

                    {activeTab === 'diff' && (
                      <div className="space-y-0.5 text-[11.5px]">
                        {activeEvent.diff.map((row, i) => (
                          <div
                            key={i}
                            className={`px-2 py-0.5 whitespace-pre ${
                              row.kind === 'add'
                                ? 'bg-[#EAB308]/10 text-[#FDE047]'
                                : row.kind === 'rem'
                                  ? 'bg-[#EF4444]/10 text-[#FCA5A5]'
                                  : 'text-[#A1A8B3]'
                            }`}
                          >
                            {row.text}
                          </div>
                        ))}
                      </div>
                    )}

                    {activeTab === 'timeline' && (
                      <div className="space-y-2 text-[11.5px]">
                        {activeEvent.timeline.map((item) => (
                          <div
                            key={item.stage}
                            className="grid sm:grid-cols-12 gap-1 sm:gap-3 border-b border-[#1D2026] pb-2 last:border-0 last:pb-0"
                          >
                            <span className="sm:col-span-3 text-[#6B7280] tabular-nums">{item.ts}</span>
                            <span className="sm:col-span-2 text-[#FACC15]">{item.stage}</span>
                            <span className="sm:col-span-7 text-[#D1D5DB]">{item.detail}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom Status & Keybinding Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#22252B] bg-[#0B0C0E] px-3.5 py-1.5 font-mono text-[10.5px] text-[#7E8694]">
                <div className="flex items-center gap-4">
                  <span>
                    <kbd className="rounded border border-[#22252B] bg-[#111317] px-1 text-[#A1A8B3]">j</kbd>
                    {' / '}
                    <kbd className="rounded border border-[#22252B] bg-[#111317] px-1 text-[#A1A8B3]">k</kbd>
                    {' navigate'}
                  </span>
                  <span>
                    <kbd className="rounded border border-[#22252B] bg-[#111317] px-1 text-[#A1A8B3]">R</kbd>
                    {' replay'}
                  </span>
                  <span className="hidden sm:inline">
                    <kbd className="rounded border border-[#22252B] bg-[#111317] px-1 text-[#A1A8B3]">/</kbd>
                    {' filter'}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span>ws connected · {activeEvent.bytes}</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities — varied editorial layout (no repeated card/row loop) */}
        <section id="capabilities" className="border-b border-[#22252B]">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-16 sm:py-20 space-y-0">
            <div className="pb-8 border-b border-[#22252B] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <h2 className="text-2xl sm:text-[1.75rem] font-semibold tracking-[-0.03em] text-[#F2F4F8]">
                What HookLab does
              </h2>
              <p className="font-mono text-[11.5px] text-[#7E8694]">
                REST API · /api/v1 · WebSocket /ws
              </p>
            </div>

            {/* 01 — Featured 2-column showcase */}
            <div className="grid lg:grid-cols-12 gap-6 lg:gap-10 py-10 items-start border-b border-[#22252B]">
              <div className="lg:col-span-5 space-y-2.5">
                <span className="font-mono text-[11px] text-[#7E8694]">{CAPABILITIES[0].index}</span>
                <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[#F2F4F8]">
                  {CAPABILITIES[0].title}
                </h3>
                <p className="text-[13.5px] leading-[1.65] text-[#A1A8B3]">
                  {CAPABILITIES[0].description}
                </p>
                <p className="pt-1 font-mono text-[11px] text-[#7E8694]">{CAPABILITIES[0].spec}</p>
              </div>
              <div className="lg:col-span-7 rounded border border-[#22252B] bg-[#111317] overflow-hidden">
                <div className="border-b border-[#22252B] bg-[#0B0C0E] px-3 py-1.5 font-mono text-[10.5px] text-[#7E8694]">
                  {CAPABILITIES[0].artifactTitle}
                </div>
                <div className="p-4">{CAPABILITIES[0].artifact}</div>
              </div>
            </div>

            {/* 02 & 03 — Side-by-side borderless columns with single vertical hairline */}
            <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#22252B] border-b border-[#22252B]">
              {[CAPABILITIES[1], CAPABILITIES[2]].map((cap, idx) => (
                <div
                  key={cap.index}
                  className={`py-10 space-y-4 ${idx === 0 ? 'md:pr-10' : 'md:pl-10'}`}
                >
                  <div className="space-y-2">
                    <span className="font-mono text-[11px] text-[#7E8694]">{cap.index}</span>
                    <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[#F2F4F8]">
                      {cap.title}
                    </h3>
                    <p className="text-[13.5px] leading-[1.65] text-[#A1A8B3]">
                      {cap.description}
                    </p>
                  </div>
                  <div className="rounded border border-[#22252B] bg-[#111317] p-3.5 overflow-x-auto">
                    {cap.artifact}
                  </div>
                  <p className="font-mono text-[11px] text-[#7E8694]">{cap.spec}</p>
                </div>
              ))}
            </div>

            {/* 04 — Full-width horizontal log strip */}
            <div className="pt-10 space-y-5">
              <div className="grid lg:grid-cols-12 gap-4 items-end">
                <div className="lg:col-span-7 space-y-2">
                  <span className="font-mono text-[11px] text-[#7E8694]">{CAPABILITIES[3].index}</span>
                  <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[#F2F4F8]">
                    {CAPABILITIES[3].title}
                  </h3>
                  <p className="text-[13.5px] leading-[1.65] text-[#A1A8B3] max-w-[600px]">
                    {CAPABILITIES[3].description}
                  </p>
                </div>
                <p className="lg:col-span-5 lg:text-right font-mono text-[11px] text-[#7E8694]">
                  {CAPABILITIES[3].spec}
                </p>
              </div>
              <div className="rounded border border-[#22252B] bg-[#111317] p-4 overflow-x-auto">
                {CAPABILITIES[3].artifact}
              </div>
            </div>
          </div>
        </section>

        {/* Horizontal Pipeline Workflow — connected steps, zero boxes */}
        <section id="workflow" className="border-b border-[#22252B]">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-16 sm:py-20">
            <h2 className="text-2xl sm:text-[2rem] font-semibold tracking-[-0.03em] text-[#F2F4F8] mb-10">
              How it works
            </h2>

            <div className="grid md:grid-cols-3 gap-8 md:gap-0 relative">
              {PIPELINE_STEPS.map((step, i) => (
                <div
                  key={step.code}
                  className={`${
                    i > 0 ? 'md:border-l md:border-[#22252B] md:pl-8' : ''
                  } ${i < PIPELINE_STEPS.length - 1 ? 'md:pr-8' : ''} space-y-2.5`}
                >
                  <div className="flex items-center gap-2 font-mono text-[12px] font-semibold text-[#F2F4F8]">
                    <span>{step.code}</span>
                    {i < PIPELINE_STEPS.length - 1 && (
                      <span className="hidden md:inline text-[#7E8694] ml-auto">→</span>
                    )}
                  </div>
                  <span className="text-emerald-400">{step.cmd}</span>
                  <p className="text-[13.5px] leading-[1.6] text-[#A1A8B3]">{step.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Minimal Monochrome Stack Row */}
        <section className="border-b border-[#22252B]">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#7E8694] shrink-0">
              Stack
            </span>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[12px] text-[#A1A8B3]">
              {STACK.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </div>
        </section>

        {/* Full-width Flat CTA Band — zero box, zero decorative icon */}
        <section className="border-b border-[#22252B] bg-[#111317]">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <h2 className="text-[20px] sm:text-[24px] font-semibold tracking-[-0.025em] text-[#F2F4F8]">
                Start debugging webhooks in under a minute.
              </h2>
              <p className="text-[14px] text-[#A1A8B3]">
                Create an endpoint, point your provider at it, and watch requests arrive live.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/login"
                className="inline-flex h-10 items-center justify-center rounded-md border border-[#2C3038] bg-[#0B0C0E] hover:bg-[#181B21] hover:border-[#3E4450] active:translate-y-px px-4 text-[13px] font-medium text-[#E6E9EF] hover:text-white transition-all duration-150"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="group inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#EAB308] hover:bg-[#FACC15] active:translate-y-px px-5 text-[13px] font-semibold text-[#0B0C0E] border border-[#EAB308] hover:border-[#FDE047] shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] transition-all duration-150"
              >
                <span>Create workspace</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Utilitarian Footer */}
      <footer className="bg-[#0B0C0E]">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 font-mono text-[11px] text-[#7E8694]">
          <div className="flex items-center gap-2">
            <Webhook className="w-3.5 h-3.5 text-[#A1A8B3]" />
            <span className="text-[#A1A8B3]">hooklab</span>
            <span>·</span>
            <span>webhook capture, diff &amp; replay</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/login" className="hover:text-[#F2F4F8] transition-colors">
              Sign in
            </Link>
            <Link to="/register" className="hover:text-[#F2F4F8] transition-colors">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
