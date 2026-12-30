import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Check, GitCompare, RotateCcw, ShieldCheck, Webhook } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Button } from '../components/ui/Button.jsx';
import { HealthPill } from '../components/ui/HealthPill.jsx';

const SAMPLE_PAYLOAD = `{
  "event": "invoice.payment_succeeded",
  "id": "evt_01J9K7M2P8XQ",
  "data": {
    "customer": "cus_dev_4921",
    "amount_paid": 4900,
    "currency": "usd"
  }
}`;

export function AuthPage({ defaultMode = 'login' }) {
  const { isAuthenticated, login, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState(defaultMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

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
        toast.success('Account created. Welcome to HookLab.');
      } else {
        await login({ email: email.trim(), password });
        toast.success('Signed in');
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
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#090c12]">
      {/* Left: Form */}
      <div className="lg:col-span-5 flex flex-col justify-between px-6 py-8 sm:px-10 lg:px-12 border-r border-[#1e2736]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md border border-emerald-500/40 bg-emerald-500/12 text-emerald-400">
              <Webhook className="w-4 h-4" />
            </div>
            <span className="font-mono text-base font-semibold text-white tracking-tight">HookLab</span>
          </div>
          <HealthPill compact />
        </div>

        <div className="mx-auto w-full max-w-sm py-12">
          <div className="mb-7">
            <h1 className="text-2xl font-semibold text-white tracking-tight">
              {mode === 'login' ? 'Sign in to workspace' : 'Create developer account'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-400">
              {mode === 'login'
                ? 'Inspect, validate, diff, and replay incoming webhooks.'
                : 'Start capturing and debugging webhooks in seconds.'}
            </p>
          </div>

          <div className="mb-5 grid grid-cols-2 rounded-lg border border-[#1e2736] bg-[#0d1118] p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`rounded-md py-1.5 transition-colors ${
                mode === 'login' ? 'bg-[#1a2436] text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`rounded-md py-1.5 transition-colors ${
                mode === 'register' ? 'bg-[#1a2436] text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Create account
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-lg border border-[#2b374d] bg-[#0d1118] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/40"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full rounded-lg border border-[#2b374d] bg-[#0d1118] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/40"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 8 characters' : '••••••••'}
                className="w-full rounded-lg border border-[#2b374d] bg-[#0d1118] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/40"
              />
            </div>

            <Button type="submit" variant="primary" size="md" loading={submitting} className="w-full mt-2">
              {mode === 'login' ? 'Sign in' : 'Create account'}
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </Button>
          </form>
        </div>

        <p className="text-[11px] font-mono text-slate-500">
          HttpOnly refresh rotation • HMAC-SHA256 verification • BullMQ replay queue
        </p>
      </div>

      {/* Right: Technical Inspector Preview */}
      <div className="hidden lg:flex lg:col-span-7 flex-col justify-center px-12 xl:px-16 bg-[#070a0f] relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
          aria-hidden="true"
        />
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#2b374d] bg-[#0d1118] px-3 py-1 font-mono text-[11px] text-slate-300 mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-live-dot" />
            Real-time webhook workbench
          </div>

          <h2 className="text-3xl font-semibold text-white tracking-tight leading-tight">
            Debug production webhooks without guessing what arrived.
          </h2>

          <div className="mt-8 rounded-xl border border-[#1e2736] bg-[#0b0f16] shadow-2xl shadow-black/50 overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#1e2736] bg-[#0f141e] px-4 py-2.5">
              <div className="flex items-center gap-2 font-mono text-[11px]">
                <span className="rounded border border-emerald-500/30 bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                  POST
                </span>
                <span className="text-slate-300">/hooks/ep_9x2k7m4q8p</span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px] text-emerald-300">
                <Check className="w-3.5 h-3.5" />
                <span>200 OK · 14 ms</span>
              </div>
            </div>

            <div className="grid sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#1e2736]">
              <div className="sm:col-span-2 p-4 space-y-2.5 text-[11px] font-mono">
                <p className="text-[10px] uppercase tracking-wider text-slate-500">Checks</p>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Signature</span>
                  <span className="text-emerald-300">hmac-sha256 ok</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Schema</span>
                  <span className="text-emerald-300">3/3 rules valid</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Size</span>
                  <span className="text-slate-200 tabular-nums">184 B</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Stream</span>
                  <span className="text-sky-300">ws pushed</span>
                </div>
              </div>
              <div className="sm:col-span-3 p-4 bg-[#080b10]">
                <pre className="font-mono text-xs leading-relaxed text-slate-300 overflow-x-auto">
                  {SAMPLE_PAYLOAD}
                </pre>
              </div>
            </div>
          </div>

          <div className="mt-7 grid grid-cols-3 gap-4">
            <div className="rounded-lg border border-[#1e2736] bg-[#0b0f16]/80 p-3.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 mb-2" />
              <p className="text-xs font-medium text-white">HMAC Verification</p>
              <p className="mt-0.5 text-[11px] text-slate-400">Encrypted signing secrets with one-click rotation.</p>
            </div>
            <div className="rounded-lg border border-[#1e2736] bg-[#0b0f16]/80 p-3.5">
              <GitCompare className="w-4 h-4 text-sky-400 mb-2" />
              <p className="text-xs font-medium text-white">Payload Diffing</p>
              <p className="mt-0.5 text-[11px] text-slate-400">Compare headers and JSON bodies across any two events.</p>
            </div>
            <div className="rounded-lg border border-[#1e2736] bg-[#0b0f16]/80 p-3.5">
              <RotateCcw className="w-4 h-4 text-amber-400 mb-2" />
              <p className="text-xs font-medium text-white">Idempotent Replay</p>
              <p className="mt-0.5 text-[11px] text-slate-400">Queue single or batch replays with full attempt logs.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
