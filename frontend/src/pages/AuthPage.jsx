import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Check, Eye, EyeOff, Loader2, Webhook } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { HealthPill } from '../components/ui/HealthPill.jsx';

const INSPECTOR_TABS = [
  { id: 'payload', label: 'Payload' },
  { id: 'headers', label: 'Headers' },
  { id: 'schema', label: 'Schema' },
  { id: 'diff', label: 'Diff' },
];

const INSPECTOR_HEADERS = [
  ['content-type', 'application/json; charset=utf-8'],
  ['x-hub-signature-256', 'sha256=8f4e2a91c7b0…d19c'],
  ['x-request-id', 'req_01j9k7m2p8xq4'],
  ['user-agent', 'Stripe/1.0 (+https://stripe.com/docs/webhooks)'],
  ['content-length', '184'],
];

const SCHEMA_CHECKS = [
  { field: 'event', rule: 'string · required', ok: true },
  { field: 'data.customer', rule: 'string · required', ok: true },
  { field: 'data.amount_paid', rule: 'number · required', ok: true },
];

export function AuthPage({ defaultMode = 'login' }) {
  const { isAuthenticated, login, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState(defaultMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [inspectorTab, setInspectorTab] = useState('payload');

  if (isAuthenticated) {
    const dest = location.state?.from?.pathname || '/dashboard';
    return <Navigate to={dest} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await register({ name: name.trim(), email: email.trim(), password });
        toast.success('Account created.');
      } else {
        await login({ email: email.trim(), password });
        toast.success('Signed in.');
      }
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
  }

  return (
    <div
      className="min-h-screen grid lg:grid-cols-12 bg-[#0B0C0E] text-[#F2F4F8]"
      style={{ fontFamily: '"Inter", "IBM Plex Sans", -apple-system, BlinkMacSystemFont, sans-serif' }}
    >
      {/* Left Panel: Auth Form */}
      <div className="lg:col-span-5 flex flex-col justify-between px-6 py-6 sm:px-10 lg:px-12 border-r border-[#22252B] bg-[#0B0C0E]">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2 text-[#F2F4F8] hover:opacity-90 transition-opacity">
            <Webhook className="w-4 h-4 text-[#A1A8B3]" strokeWidth={2} />
            <span className="font-mono text-[13px] font-semibold tracking-tight">hooklab</span>
          </Link>
          <HealthPill compact />
        </div>

        {/* Form container */}
        <div className="mx-auto w-full max-w-[360px] py-12">
          <div className="mb-7">
            <h1 className="text-[1.5rem] font-semibold text-[#F2F4F8] tracking-[-0.025em]">
              {mode === 'login' ? 'Sign in to workspace' : 'Create developer account'}
            </h1>
            <p className="mt-1.5 text-[13.5px] leading-[1.5] text-[#A1A8B3]">
              {mode === 'login'
                ? 'Inspect, verify, and replay captured webhooks.'
                : 'Provision capture endpoints and stream events over WebSocket.'}
            </p>
          </div>

          {/* Sharp bottom-underline tabs */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mb-6 flex items-center gap-6 border-b border-[#22252B]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`pb-2.5 text-[13px] font-medium border-b-2 -mb-px transition-colors ${
                mode === 'login'
                  ? 'border-[#F2F4F8] text-[#F2F4F8]'
                  : 'border-transparent text-[#7E8694] hover:text-[#A1A8B3]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              className={`pb-2.5 text-[13px] font-medium border-b-2 -mb-px transition-colors ${
                mode === 'register'
                  ? 'border-[#F2F4F8] text-[#F2F4F8]'
                  : 'border-transparent text-[#7E8694] hover:text-[#A1A8B3]'
              }`}
            >
              Create account
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2 rounded border border-[#EF4444]/35 bg-[#EF4444]/10 px-3 py-2.5 text-[12.5px] text-[#FCA5A5]"
            >
              <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="block text-[12.5px] font-medium text-[#D1D5DB] mb-1.5">
                  Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  autoComplete="name"
                  aria-invalid={Boolean(error)}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded border border-[#262A33] bg-[#13161B] px-3 py-2 text-[13.5px] text-[#F2F4F8] placeholder-[#6B7280] focus:border-[#22C55E] focus:outline-none transition-colors"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-[12.5px] font-medium text-[#D1D5DB] mb-1.5">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                aria-invalid={Boolean(error)}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full rounded border border-[#262A33] bg-[#13161B] px-3 py-2 text-[13.5px] text-[#F2F4F8] placeholder-[#6B7280] focus:border-[#22C55E] focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-[12.5px] font-medium text-[#D1D5DB] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  aria-invalid={Boolean(error)}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                  className="w-full rounded border border-[#262A33] bg-[#13161B] pl-3 pr-9 py-2 text-[13.5px] text-[#F2F4F8] placeholder-[#6B7280] focus:border-[#22C55E] focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7E8694] hover:text-[#F2F4F8] transition-colors p-0.5"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded bg-[#EDEDEF] hover:bg-white text-[#0B0C0E] px-4 py-2 text-[13px] font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{mode === 'login' ? 'Sign in' : 'Create account'}</span>
            </button>
          </form>
        </div>

        {/* Bottom security metadata line — WCAG AA readable */}
        <p className="mx-auto w-full max-w-[360px] lg:mx-0 font-mono text-[11px] leading-[1.6] text-[#8B93A1]">
          HttpOnly refresh rotation · HMAC-SHA256 verification · BullMQ replay queue
        </p>
      </div>

      {/* Right Panel: Interactive Live Request Inspector */}
      <div className="hidden lg:flex lg:col-span-7 flex-col justify-center px-12 xl:px-16 bg-[#0F1115]">
        <div className="mx-auto w-full max-w-[660px] space-y-3">
          {/* Inspector card */}
          <div className="rounded border border-[#22252B] bg-[#0B0C0E] overflow-hidden">
            {/* Top request bar */}
            <div className="flex items-center justify-between gap-4 border-b border-[#22252B] bg-[#111317] px-4 py-2.5 font-mono text-[11.5px]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-[#22C55E] font-semibold shrink-0">POST</span>
                <span className="text-[#D1D5DB] truncate">/hooks/ep_9x2k7m4q8p</span>
              </div>
              <div className="flex items-center gap-2 text-[#22C55E] shrink-0 tabular-nums">
                <Check className="w-3.5 h-3.5" />
                <span>200 OK · 14 ms</span>
              </div>
            </div>

            {/* Split panes: Checks + Tabbed Body */}
            <div className="grid grid-cols-12 divide-x divide-[#22252B]">
              {/* Left CHECKS pane */}
              <div className="col-span-5 p-4 space-y-3 bg-[#0B0C0E] font-mono text-[11.5px]">
                <p className="text-[10.5px] uppercase tracking-wider text-[#7E8694]">Checks</p>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#8B93A1]">signature</span>
                    <span className="text-[#22C55E]">hmac-sha256 ok</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#8B93A1]">schema</span>
                    <span className="text-[#22C55E]">3/3 rules valid</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#8B93A1]">size</span>
                    <span className="text-[#D1D5DB] tabular-nums">184 B</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#8B93A1]">stream</span>
                    <span className="text-[#93C5FD]">ws pushed</span>
                  </div>
                </div>
                <div className="border-t border-[#22252B] pt-3 space-y-1.5 text-[11px] text-[#7E8694]">
                  <div>event: evt_01j9k7m2</div>
                  <div>ttl: 30d retention</div>
                </div>
              </div>

              {/* Right tab strip + inspector output */}
              <div className="col-span-7 flex flex-col bg-[#0E1014] min-w-0">
                <div className="flex items-center border-b border-[#22252B] px-2">
                  {INSPECTOR_TABS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setInspectorTab(t.id)}
                      className={`px-3 py-2 font-mono text-[11px] border-b transition-colors whitespace-nowrap ${
                        inspectorTab === t.id
                          ? 'border-[#22C55E] text-[#F2F4F8]'
                          : 'border-transparent text-[#7E8694] hover:text-[#D1D5DB]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="p-4 font-mono text-[12px] leading-[1.65] min-h-[14rem] overflow-x-auto">
                  {inspectorTab === 'payload' && (
                    <pre className="text-[#D1D5DB]">
{`{
  `}<span className="text-[#93C5FD]">"event"</span>{`: `}<span className="text-[#86EFAC]">"invoice.payment_succeeded"</span>{`,
  `}<span className="text-[#93C5FD]">"id"</span>{`: `}<span className="text-[#86EFAC]">"evt_01J9K7M2P8XQ"</span>{`,
  `}<span className="text-[#93C5FD]">"data"</span>{`: {
    `}<span className="text-[#93C5FD]">"customer"</span>{`: `}<span className="text-[#86EFAC]">"cus_dev_4921"</span>{`,
    `}<span className="text-[#93C5FD]">"amount_paid"</span>{`: `}<span className="text-[#FCD34D]">4900</span>{`,
    `}<span className="text-[#93C5FD]">"currency"</span>{`: `}<span className="text-[#86EFAC]">"usd"</span>{`
  }
}`}
                    </pre>
                  )}

                  {inspectorTab === 'headers' && (
                    <table className="w-full text-left border-collapse text-[11.5px]">
                      <tbody>
                        {INSPECTOR_HEADERS.map(([k, v]) => (
                          <tr key={k} className="border-b border-[#22252B] last:border-0">
                            <td className="py-1.5 pr-3 text-[#93C5FD] whitespace-nowrap align-top">
                              {k}
                            </td>
                            <td className="py-1.5 text-[#D1D5DB] break-all">{v}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}

                  {inspectorTab === 'schema' && (
                    <div className="space-y-2 text-[11.5px]">
                      {SCHEMA_CHECKS.map((item) => (
                        <div
                          key={item.field}
                          className="flex items-center justify-between gap-3 border-b border-[#22252B] pb-2 last:border-0"
                        >
                          <div>
                            <div className="text-[#F2F4F8]">{item.field}</div>
                            <div className="text-[10.5px] text-[#7E8694]">{item.rule}</div>
                          </div>
                          <span className="text-[#22C55E]">pass</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {inspectorTab === 'diff' && (
                    <div className="space-y-1 text-[11.5px]">
                      <div className="px-2 py-0.5 bg-[#EF4444]/10 text-[#FCA5A5]">
                        - headers.x-retry-count: "0"
                      </div>
                      <div className="px-2 py-0.5 bg-[#22C55E]/10 text-[#86EFAC]">
                        + headers.x-retry-count: "1"
                      </div>
                      <div className="px-2 py-0.5 text-[#8B93A1]">
                        {'  '}data.currency: "usd"
                      </div>
                      <div className="px-2 py-0.5 bg-[#EF4444]/10 text-[#FCA5A5]">
                        - data.amount_paid: 4200
                      </div>
                      <div className="px-2 py-0.5 bg-[#22C55E]/10 text-[#86EFAC]">
                        + data.amount_paid: 4900
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Single quiet technical footer line */}
          <div className="flex items-center justify-between font-mono text-[11px] text-[#7E8694] px-0.5">
            <span>raw buffer preserved up to 1 MB · timing-safe HMAC check</span>
            <span>
              <kbd className="rounded border border-[#22252B] bg-[#13161B] px-1 text-[#A1A8B3]">j</kbd>
              {' / '}
              <kbd className="rounded border border-[#22252B] bg-[#13161B] px-1 text-[#A1A8B3]">k</kbd>
              {' · '}
              <kbd className="rounded border border-[#22252B] bg-[#13161B] px-1 text-[#A1A8B3]">R</kbd>
              {' replay'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
