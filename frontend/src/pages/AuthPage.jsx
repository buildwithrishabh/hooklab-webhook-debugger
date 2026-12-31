import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Check, Eye, EyeOff, Loader2, Webhook } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { HealthPill } from '../components/ui/HealthPill.jsx';

const INSPECTOR_TABS = [
  { id: 'payload', label: 'Body' },
  { id: 'headers', label: 'Headers' },
  { id: 'schema', label: 'Checks' },
  { id: 'diff', label: 'Compare' },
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
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#09090b] text-[#f4f4f5]">
      {/* Left Panel: Auth Form */}
      <div className="lg:col-span-5 flex flex-col justify-between px-6 py-6 sm:px-10 lg:px-12 border-r border-white/[0.08] bg-[#09090b]">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2 text-[#f4f4f5] hover:opacity-90 transition-opacity">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#eab308]/15 border border-[#eab308]/30">
              <Webhook className="w-3.5 h-3.5 text-[#eab308]" strokeWidth={2.2} />
            </span>
            <span className="font-mono text-[13.5px] font-semibold tracking-tight">hooklab</span>
          </Link>
          <HealthPill compact />
        </div>

        {/* Form container */}
        <div className="mx-auto w-full max-w-[368px] py-12">
          <div className="mb-7">
            <h1 className="text-[1.55rem] font-semibold text-zinc-100 tracking-[-0.025em]">
              {mode === 'login' ? 'Sign in to workspace' : 'Create developer account'}
            </h1>
            <p className="mt-1.5 text-[13.5px] leading-[1.55] text-zinc-400">
              {mode === 'login'
                ? 'View, check, and resend your captured webhooks.'
                : 'Create webhook URLs and watch incoming requests live.'}
            </p>
          </div>

          {/* Underline tabs */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mb-6 flex items-center gap-6 border-b border-white/[0.08]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`pb-2.5 text-[13px] font-medium border-b-2 -mb-px transition-colors duration-150 ${
                mode === 'login'
                  ? 'border-[#eab308] text-zinc-100'
                  : 'border-transparent text-zinc-500 hover:text-zinc-300'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              className={`pb-2.5 text-[13px] font-medium border-b-2 -mb-px transition-colors duration-150 ${
                mode === 'register'
                  ? 'border-[#eab308] text-zinc-100'
                  : 'border-transparent text-zinc-500 hover:text-zinc-300'
              }`}
            >
              Create account
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2 rounded-md border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-[12.5px] text-rose-300"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="block text-[12.5px] font-medium text-zinc-300 mb-1.5">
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
                  className="w-full rounded-md border border-white/[0.1] bg-[#141417] px-3 py-2 text-[13.5px] text-zinc-100 placeholder-zinc-500 focus:border-[#eab308] focus:outline-none transition-colors"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-[12.5px] font-medium text-zinc-300 mb-1.5">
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
                className="w-full rounded-md border border-white/[0.1] bg-[#141417] px-3 py-2 text-[13.5px] text-zinc-100 placeholder-zinc-500 focus:border-[#eab308] focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-[12.5px] font-medium text-zinc-300 mb-1.5">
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
                  className="w-full rounded-md border border-white/[0.1] bg-[#141417] pl-3 pr-9 py-2 text-[13.5px] text-zinc-100 placeholder-zinc-500 focus:border-[#eab308] focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 transition-colors p-0.5"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-[#eab308] hover:bg-[#facc15] active:translate-y-px border border-[#eab308] hover:border-[#fde047] text-[#09090b] px-4 text-[13px] font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-all duration-150 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{mode === 'login' ? 'Sign in' : 'Create account'}</span>
            </button>
          </form>
        </div>

        {/* Clean single-line footer without orphan wrap */}
        <p className="mx-auto w-full max-w-[368px] lg:max-w-none lg:mx-0 font-mono text-[10.5px] text-zinc-500 whitespace-nowrap overflow-hidden text-ellipsis">
          HttpOnly sessions · HMAC-SHA256 verified · Safe replay queue
        </p>
      </div>

      {/* Right Panel: Live Request Inspector Preview */}
      <div className="hidden lg:flex lg:col-span-7 flex-col justify-center px-12 xl:px-16 bg-[#0f0f11] hero-grid">
        <div className="mx-auto w-full max-w-[660px] space-y-3">
          <div className="rounded-xl border border-white/[0.1] bg-[#09090b] overflow-hidden shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)]">
            {/* Top request bar */}
            <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] bg-[#141417] px-4 py-2.5 font-mono text-[11.5px]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="rounded border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-sky-300 shrink-0">
                  POST
                </span>
                <span className="text-zinc-200 truncate">/hooks/ep_9x2k7m4q8p</span>
              </div>
              <div className="flex items-center gap-1.5 text-emerald-400 shrink-0 tabular-nums">
                <Check className="w-3.5 h-3.5" />
                <span>200 OK · 14 ms</span>
              </div>
            </div>

            {/* Split panes: Checks + Tabbed Body */}
            <div className="grid grid-cols-12 divide-x divide-white/[0.08]">
              <div className="col-span-5 p-4 space-y-3 bg-[#09090b] font-mono text-[11.5px]">
                <p className="text-[10.5px] uppercase tracking-wider text-zinc-500">Checks</p>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">signature</span>
                    <span className="text-emerald-400">hmac-sha256 ok</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">schema</span>
                    <span className="text-emerald-400">3/3 rules valid</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">size</span>
                    <span className="text-zinc-200 tabular-nums">184 B</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">stream</span>
                    <span className="text-sky-400">ws pushed</span>
                  </div>
                </div>
                <div className="border-t border-white/[0.08] pt-3 space-y-1.5 text-[11px] text-zinc-500 tabular-nums">
                  <div>event: evt_01j9k7m2</div>
                  <div>ttl: 30d retention</div>
                </div>
              </div>

              <div className="col-span-7 flex flex-col bg-[#0f0f11] min-w-0">
                <div className="flex items-center border-b border-white/[0.08] px-2">
                  {INSPECTOR_TABS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setInspectorTab(t.id)}
                      className={`px-3 py-2 font-mono text-[11px] border-b-2 -mb-px transition-colors whitespace-nowrap ${
                        inspectorTab === t.id
                          ? 'border-[#eab308] text-zinc-100'
                          : 'border-transparent text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="p-4 font-mono text-[12px] leading-[1.65] min-h-[14rem] overflow-x-auto">
                  {inspectorTab === 'payload' && (
                    <pre className="text-zinc-300">
{`{
  `}<span className="text-sky-300">"event"</span>{`: `}<span className="text-emerald-300">"invoice.payment_succeeded"</span>{`,
  `}<span className="text-sky-300">"id"</span>{`: `}<span className="text-emerald-300">"evt_01J9K7M2P8XQ"</span>{`,
  `}<span className="text-sky-300">"data"</span>{`: {
    `}<span className="text-sky-300">"customer"</span>{`: `}<span className="text-emerald-300">"cus_dev_4921"</span>{`,
    `}<span className="text-sky-300">"amount_paid"</span>{`: `}<span className="text-amber-300">4900</span>{`,
    `}<span className="text-sky-300">"currency"</span>{`: `}<span className="text-emerald-300">"usd"</span>{`
  }
}`}
                    </pre>
                  )}

                  {inspectorTab === 'headers' && (
                    <table className="w-full text-left border-collapse text-[11.5px]">
                      <tbody>
                        {INSPECTOR_HEADERS.map(([k, v]) => (
                          <tr key={k} className="border-b border-white/[0.06] last:border-0">
                            <td className="py-1.5 pr-3 text-sky-300 whitespace-nowrap align-top">
                              {k}
                            </td>
                            <td className="py-1.5 text-zinc-300 break-all">{v}</td>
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
                          className="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-2 last:border-0"
                        >
                          <div>
                            <div className="text-zinc-100">{item.field}</div>
                            <div className="text-[10.5px] text-zinc-500">{item.rule}</div>
                          </div>
                          <span className="text-emerald-400">pass</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {inspectorTab === 'diff' && (
                    <div className="space-y-1 text-[11.5px]">
                      <div className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-300">
                        - headers.x-retry-count: "0"
                      </div>
                      <div className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300">
                        + headers.x-retry-count: "1"
                      </div>
                      <div className="px-2 py-0.5 text-zinc-400">
                        {'  '}data.currency: "usd"
                      </div>
                      <div className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-300">
                        - data.amount_paid: 4200
                      </div>
                      <div className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300">
                        + data.amount_paid: 4900
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between font-mono text-[11px] text-zinc-500 px-0.5">
            <span>raw body saved up to 1 MB · HMAC-SHA256 signature check</span>
            <span>
              <kbd className="kbd">j</kbd>
              {' / '}
              <kbd className="kbd">k</kbd>
              {' · '}
              <kbd className="kbd">R</kbd>
              {' replay'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
