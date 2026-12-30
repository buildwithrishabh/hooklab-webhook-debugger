import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Copy, Webhook } from 'lucide-react';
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
      { type: 'kv', indent: 2, k: '"type"', v: '"invoice.paid"', vCls: 'text-[#86efac]' },
      { type: 'kv', indent: 2, k: '"id"', v: '"evt_01j9k7m2p8xq"', vCls: 'text-[#86efac]' },
      { type: 'kv', indent: 2, k: '"created"', v: '1735568528', vCls: 'text-[#fcd34d]' },
      { type: 'objStart', indent: 2, k: '"data"' },
      { type: 'kv', indent: 4, k: '"customer"', v: '"cus_9f2a1d"', vCls: 'text-[#86efac]' },
      { type: 'kv', indent: 4, k: '"amount_paid"', v: '4900', vCls: 'text-[#fcd34d]' },
      { type: 'kv', indent: 4, k: '"currency"', v: '"usd"', vCls: 'text-[#86efac]', comma: false },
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
      { type: 'kv', indent: 2, k: '"action"', v: '"completed"', vCls: 'text-[#86efac]' },
      { type: 'kv', indent: 2, k: '"conclusion"', v: '"failure"', vCls: 'text-[#fca5a5]' },
      { type: 'objStart', indent: 2, k: '"repository"' },
      { type: 'kv', indent: 4, k: '"full_name"', v: '"acme/payments-api"', vCls: 'text-[#86efac]' },
      { type: 'kv', indent: 4, k: '"default_branch"', v: '"main"', vCls: 'text-[#86efac]', comma: false },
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
      { type: 'kv', indent: 2, k: '"type"', v: '"subscription.updated"', vCls: 'text-[#86efac]' },
      { type: 'kv', indent: 2, k: '"plan"', v: '"pro_annual"', vCls: 'text-[#86efac]' },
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
    title: 'Raw-body HMAC-SHA256 verification',
    description:
      'Signatures are computed against the exact raw byte buffer before JSON parsing. Signing secrets are encrypted at rest, returned once on creation or rotation, and mismatches are still stored so you can inspect the broken request.',
    spec: 'header: x-webhook-signature / custom · max body: 1 MB',
    artifactTitle: 'verify.log',
    artifact: (
      <div className="font-mono text-[11.5px] leading-[1.7] text-[#A1A8B3]">
        <div><span className="text-[#7E8694]">algorithm</span>   hmac-sha256 (timingSafeEqual)</div>
        <div><span className="text-[#7E8694]">header</span>      x-hub-signature-256</div>
        <div><span className="text-[#7E8694]">secret_hint</span> …9f3a (AES-256-GCM encrypted)</div>
        <div className="mt-2 border-t border-[#22252B] pt-2 text-[#F2F4F8]">
          <span className="text-[#22C55E]">PASS</span> signature digest matches raw payload (214 B)
        </div>
      </div>
    ),
  },
  {
    index: '02',
    title: 'Dot-path JSON validation',
    description:
      'Attach up to 50 schema rules per endpoint for required fields, primitive types, and enum values. Invalid payloads are flagged in the event stream without dropping the webhook or returning a 4xx to the sender.',
    spec: 'types: string · number · boolean · object · array',
    artifactTitle: 'validation_errors.json',
    artifact: (
      <pre className="font-mono text-[11.5px] leading-[1.7] text-[#D1D5DB] overflow-x-auto">
{`[
  {
    `}<span className="text-[#93C5FD]">"field"</span>{`: `}<span className="text-[#86EFAC]">"data.amount"</span>{`,
    `}<span className="text-[#93C5FD]">"message"</span>{`: `}<span className="text-[#FCA5A5]">"Expected number, received string"</span>{`
  }
]`}
      </pre>
    ),
  },
  {
    index: '03',
    title: 'Structural diff across headers and body',
    description:
      'Select any two captured events to compute an exact structural diff. Spot retried header mutations, changed numeric fields, or missing nested keys without copying payloads into an external tool.',
    spec: 'GET /api/v1/endpoints/:id/events/compare?leftId=&rightId=',
    artifactTitle: 'compare.diff',
    artifact: (
      <div className="font-mono text-[11.5px] leading-[1.75]">
        <div className="px-2 bg-[#EF4444]/10 text-[#FCA5A5]">- headers.x-retry-count: "0"</div>
        <div className="px-2 bg-[#22C55E]/10 text-[#86EFAC]">+ headers.x-retry-count: "1"</div>
        <div className="px-2 text-[#A1A8B3]">  body.data.currency: "usd"</div>
        <div className="px-2 bg-[#EF4444]/10 text-[#FCA5A5]">- body.data.amount: 1000</div>
        <div className="px-2 bg-[#22C55E]/10 text-[#86EFAC]">+ body.data.amount: 1500</div>
      </div>
    ),
  },
  {
    index: '04',
    title: 'Idempotent BullMQ replay & SSRF guard',
    description:
      'Forward single events or batch-replay up to 25 failed deliveries. Every job accepts an Idempotency-Key header, validates target URLs against private IP ranges, and retries up to 3 times with exponential backoff.',
    spec: '202 Accepted · max 3 attempts · 1–90d TTL retention',
    artifactTitle: 'delivery.attempts',
    artifact: (
      <div className="font-mono text-[11.5px] leading-[1.7] text-[#A1A8B3]">
        <div><span className="text-[#7E8694]">#1</span>  <span className="text-[#FCA5A5]">502</span>  412 ms  backoff 2s</div>
        <div><span className="text-[#7E8694]">#2</span>  <span className="text-[#FCA5A5]">502</span>  389 ms  backoff 4s</div>
        <div><span className="text-[#7E8694]">#3</span>  <span className="text-[#22C55E]">200</span>   38 ms  succeeded</div>
        <div className="mt-2 border-t border-[#22252B] pt-2 text-[#7E8694]">
          key: replay-7a91c0-1735568528
        </div>
      </div>
    ),
  },
];

const PIPELINE_STEPS = [
  {
    code: '01. Provision URL',
    cmd: 'POST /api/v1/endpoints',
    detail: 'Returns a unique /hooks/:slug URL and an encrypted signing secret (shown once).',
  },
  {
    code: '02. Stream & Verify',
    cmd: 'WS /ws · endpoint:join',
    detail: 'Raw payloads are saved, HMAC-checked, schema-validated, and pushed live to your browser.',
  },
  {
    code: '03. Diff & Replay',
    cmd: 'POST /api/v1/events/:id/replays',
    detail: 'Compare retries, patch your handler, and re-deliver with idempotency protection.',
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
      {copied ? <Check className="w-3 h-3 text-[#22C55E]" /> : <Copy className="w-3 h-3" />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

export function HomePage() {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [activeTab, setActiveTab] = useState('body');
  const activeEvent = DEMO_EVENTS[selectedIdx];

  return (
    <div
      className="min-h-screen bg-[#0B0C0E] text-[#F2F4F8] flex flex-col"
      style={{ fontFamily: '"Inter", "IBM Plex Sans", -apple-system, BlinkMacSystemFont, sans-serif' }}
    >
      {/* Top Bar — flat matte, 1px hairline, zero glassmorphism */}
      <header className="sticky top-0 z-30 border-b border-[#22252B] bg-[#0B0C0E]">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-2 text-[#F2F4F8] shrink-0">
              <Webhook className="w-4 h-4 text-[#22C55E]" strokeWidth={2.2} />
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
              className="inline-flex items-center gap-1.5 rounded bg-[#16A34A] hover:bg-[#22C55E] px-3 py-1.5 text-[13px] font-medium text-[#050806] transition-colors"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero — tight 2-column asymmetric split, zero pill badge, zero glow */}
        <section className="border-b border-[#22252B]">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-12 pb-10 sm:pt-16 sm:pb-12">
            <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-end">
              <div className="lg:col-span-7 space-y-4">
                <h1 className="text-[2rem] sm:text-[2.85rem] font-semibold tracking-[-0.03em] leading-[1.08] text-[#F2F4F8]">
                  Capture, verify, and replay webhooks.
                </h1>
                <p className="text-[15px] leading-[1.6] text-[#A1A8B3] max-w-[540px]">
                  A fast webhook inspector for backend teams. Stores raw request bytes up to 1&nbsp;MB, validates HMAC-SHA256 signatures and JSON rules, diffs retries, and replays failed deliveries via BullMQ.
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <Link
                    to="/register"
                    className="inline-flex items-center gap-2 rounded bg-[#16A34A] hover:bg-[#22C55E] px-4 py-2 text-[13px] font-medium text-[#050806] transition-colors"
                  >
                    Create workspace
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1.5 text-[13px] font-mono text-[#A1A8B3] hover:text-[#F2F4F8] transition-colors"
                  >
                    Sign in →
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
                <div className="border-t border-[#22252B] bg-[#0B0C0E] px-3 py-1.5 font-mono text-[11px] flex items-center justify-between gap-2">
                  <span className="text-[#22C55E]">200 OK</span>
                  <span className="text-[#7E8694] truncate">{`{"received":true,"eventId":"evt_7a91c04f"}`}</span>
                </div>
              </div>
            </div>

            {/* Interactive IDE / DevTools Inspector Mockup — right above the fold */}
            <div
              id="inspector"
              className="mt-10 rounded border border-[#22252B] bg-[#111317] overflow-hidden"
            >
              {/* Inspector Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#22252B] bg-[#0B0C0E] px-3 py-2">
                <div className="flex items-center gap-2.5 min-w-0 font-mono text-[11px]">
                  <span className="text-[#22C55E] inline-flex items-center gap-1.5 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                    live
                  </span>
                  <span className="text-[#22252B]">|</span>
                  <span className="text-[#A1A8B3] truncate">{activeEvent.path}</span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[11px] text-[#7E8694] tabular-nums">
                  <span>{activeEvent.bytes}</span>
                  <span>{activeEvent.latency}</span>
                  <span className="text-[#22C55E]">{activeEvent.status} OK</span>
                </div>
              </div>

              {/* Split Panes */}
              <div className="grid md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[#22252B]">
                {/* Left pane: clickable event stream */}
                <div className="md:col-span-4 bg-[#0B0C0E]" role="listbox" aria-label="Sample captured events">
                  {DEMO_EVENTS.map((ev, idx) => {
                    const isSelected = idx === selectedIdx;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => setSelectedIdx(idx)}
                        className={`w-full text-left px-3 py-2.5 border-b border-[#22252B] last:border-b-0 transition-colors ${
                          isSelected
                            ? 'bg-[#16181D] border-l-2 border-l-[#22C55E]'
                            : 'hover:bg-[#111317] border-l-2 border-l-transparent'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`font-semibold shrink-0 ${
                                ev.method === 'PATCH' ? 'text-[#C4B5FD]' : 'text-[#22C55E]'
                              }`}
                            >
                              {ev.method}
                            </span>
                            <span className="text-[#F2F4F8] truncate">{ev.id}</span>
                          </div>
                          <span className="text-[#7E8694] tabular-nums shrink-0">{ev.time}</span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[10.5px]">
                          <span className={ev.sigOk ? 'text-[#A1A8B3]' : 'text-[#FCA5A5]'}>
                            sig:{ev.sigStatus}
                          </span>
                          <span className={ev.valOk ? 'text-[#7E8694]' : 'text-[#FCA5A5]'}>
                            val:{ev.valStatus}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Right pane: inspector tabs */}
                <div className="md:col-span-8 flex flex-col bg-[#111317] min-w-0">
                  <div className="flex items-center justify-between border-b border-[#22252B] px-2 overflow-x-auto">
                    <div className="flex items-center">
                      {[
                        { id: 'body', label: 'Body' },
                        { id: 'headers', label: 'Headers' },
                        { id: 'diff', label: 'Diff' },
                        { id: 'timeline', label: 'Timeline' },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setActiveTab(t.id)}
                          className={`px-3 py-2 font-mono text-[11.5px] border-b transition-colors whitespace-nowrap ${
                            activeTab === t.id
                              ? 'border-[#22C55E] text-[#F2F4F8]'
                              : 'border-transparent text-[#7E8694] hover:text-[#F2F4F8]'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <span className="hidden sm:inline font-mono text-[10.5px] text-[#7E8694] pr-2">
                      application/json
                    </span>
                  </div>

                  <div className="p-4 font-mono text-[12px] leading-[1.65] min-h-[14.5rem] overflow-x-auto">
                    {activeTab === 'body' && (
                      <div className="text-[#D1D5DB]">
                        {activeEvent.payload.map((line, i) => {
                          const pad = ' '.repeat(line.indent || 0);
                          if (line.type === 'brace') {
                            return (
                              <div key={i} className="whitespace-pre">
                                {pad}
                                {line.text}
                              </div>
                            );
                          }
                          if (line.type === 'objStart') {
                            return (
                              <div key={i} className="whitespace-pre">
                                {pad}
                                <span className="text-[#93C5FD]">{line.k}</span>: {'{'}
                              </div>
                            );
                          }
                          return (
                            <div key={i} className="whitespace-pre">
                              {pad}
                              <span className="text-[#93C5FD]">{line.k}</span>:{' '}
                              <span className={line.vCls}>{line.v}</span>
                              {line.comma === false ? '' : ','}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {activeTab === 'headers' && (
                      <table className="w-full text-left border-collapse text-[11.5px]">
                        <tbody>
                          {activeEvent.headers.map(([k, v]) => (
                            <tr key={k} className="border-b border-[#22252B] last:border-0">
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
                                ? 'bg-[#22C55E]/10 text-[#86EFAC]'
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
                      <div className="space-y-2.5 text-[11.5px]">
                        {activeEvent.timeline.map((item) => (
                          <div
                            key={item.stage}
                            className="grid sm:grid-cols-12 gap-1 sm:gap-3 border-b border-[#22252B] pb-2 last:border-0 last:pb-0"
                          >
                            <span className="sm:col-span-3 text-[#7E8694] tabular-nums">{item.ts}</span>
                            <span className="sm:col-span-2 text-[#22C55E]">{item.stage}</span>
                            <span className="sm:col-span-7 text-[#D1D5DB]">{item.detail}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* DevTools Status / Keybinding Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#22252B] bg-[#0B0C0E] px-3 py-1.5 font-mono text-[10.5px] text-[#7E8694]">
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
                    <kbd className="rounded border border-[#22252B] bg-[#111317] px-1 text-[#A1A8B3]">⌘K</kbd>
                    {' / '}
                    <kbd className="rounded border border-[#22252B] bg-[#111317] px-1 text-[#A1A8B3]">/</kbd>
                    {' filter'}
                  </span>
                </div>
                <span>ws:// connected · room endpoint:ep_9x2k</span>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities — editorial 2-column hairline matrix (zero card grid) */}
        <section id="capabilities" className="border-b border-[#22252B]">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-16 sm:py-20">
            <div className="pb-8 border-b border-[#22252B] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <h2 className="text-2xl sm:text-[2rem] font-semibold tracking-[-0.03em] text-[#F2F4F8]">
                Capabilities
              </h2>
              <p className="font-mono text-[11.5px] text-[#7E8694]">
                REST API · /api/v1 · WebSocket /ws
              </p>
            </div>

            <div className="divide-y divide-[#22252B]">
              {CAPABILITIES.map((cap) => (
                <div
                  key={cap.index}
                  className="grid lg:grid-cols-12 gap-6 lg:gap-10 py-10 items-start"
                >
                  <div className="lg:col-span-6 space-y-2.5">
                    <span className="font-mono text-[11px] text-[#7E8694]">{cap.index}</span>
                    <h3 className="text-[18px] font-semibold tracking-[-0.02em] text-[#F2F4F8]">
                      {cap.title}
                    </h3>
                    <p className="text-[14px] leading-[1.65] text-[#A1A8B3] max-w-[520px]">
                      {cap.description}
                    </p>
                    <p className="pt-1 font-mono text-[11px] text-[#7E8694]">{cap.spec}</p>
                  </div>

                  <div className="lg:col-span-6 rounded border border-[#22252B] bg-[#111317] overflow-hidden">
                    <div className="border-b border-[#22252B] bg-[#0B0C0E] px-3 py-1.5 font-mono text-[10.5px] text-[#7E8694]">
                      {cap.artifactTitle}
                    </div>
                    <div className="p-4">{cap.artifact}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Horizontal Pipeline Workflow — connected steps, zero boxes */}
        <section id="workflow" className="border-b border-[#22252B]">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-16 sm:py-20">
            <h2 className="text-2xl sm:text-[2rem] font-semibold tracking-[-0.03em] text-[#F2F4F8] mb-10">
              Workflow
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
                  <code className="block font-mono text-[11px] text-[#22C55E]">{step.cmd}</code>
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
                Start capturing webhooks locally or on staging.
              </h2>
              <p className="text-[14px] text-[#A1A8B3]">
                HttpOnly refresh rotation, per-owner room isolation, and configurable event retention.
              </p>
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
                className="inline-flex items-center gap-2 rounded bg-[#16A34A] hover:bg-[#22C55E] px-4 py-2 text-[13px] font-medium text-[#050806] transition-colors"
              >
                Create workspace
                <ArrowRight className="w-3.5 h-3.5" />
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
