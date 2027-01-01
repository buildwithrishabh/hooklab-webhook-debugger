import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  Fingerprint,
  Layers3,
  LockKeyhole,
  RotateCcw,
  Webhook,
} from 'lucide-react';
import { useAuth } from './state/auth.jsx';
import { useToast } from './state/toast.jsx';
import { Badge, Button, ErrorBlock, JsonBlock, MethodBadge, Spinner, useDocumentTitle } from './components/ui.jsx';
import { HeroNetwork } from './components/hero-network.jsx';
import { Typewriter } from './components/typewriter.jsx';
import { Reveal } from './components/scroll-reveal.jsx';
import { Shell } from './components/shell.jsx';

const Dashboard = lazy(() => import('./pages/dashboard.jsx').then((m) => ({ default: m.Dashboard })));
const EndpointPage = lazy(() => import('./pages/endpoint.jsx').then((m) => ({ default: m.EndpointPage })));
const Settings = lazy(() => import('./pages/settings.jsx').then((m) => ({ default: m.Settings })));
const Admin = lazy(() => import('./pages/admin.jsx').then((m) => ({ default: m.Admin })));

function Protected({ children, admin = false }) {
  const { user, loading, isAdmin } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="boot-screen">
        <Spinner label="Restoring session…" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (admin && !isAdmin) return <Navigate to="/dashboard" replace />;
  return children;
}

function Landing() {
  const { user, loading } = useAuth();
  useDocumentTitle('Webhook Debugger & Replay Workspace');

  if (!loading && user) return <Navigate to="/dashboard" replace />;

  return (
    <div className="landing">
      <header className="landing-nav">
        <Link className="brand" to="/">
          <span className="brand-mark">
            <Webhook size={16} />
          </span>
          <span>hooklab</span>
        </Link>

        <nav className="landing-links" aria-label="Landing navigation">
          <a href="#features">Features</a>
          <a href="#workflow">How it works</a>
        </nav>

        <div className="landing-nav-actions">
          <Link className="button ghost small" to="/login">
            Sign in
          </Link>
          <Link className="button primary small" to="/register">
            Get started
            <ArrowRight size={14} />
          </Link>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy hero-enter">
            <div className="hero-eyebrow">
              <span className="live-dot" aria-hidden="true" />
              Webhook debugging workspace
            </div>

            <h1>
              See what your webhooks <em>actually do.</em>
            </h1>

            <Typewriter />

            <p className="hero-lede">
              Capture every incoming request, inspect headers and raw payloads in real time, verify
              HMAC signatures, and replay deliveries safely against your staging app.
            </p>

            <div className="hero-ctas">
              <Link to="/register" className="button primary large cta-arrow">
                Create your workspace
                <ArrowRight size={16} />
              </Link>
              <Link to="/login" className="button secondary large">
                Sign in
              </Link>
            </div>

            <div className="hero-proof">
              <span>
                <Check size={14} />
                Ready in one URL
              </span>
              <span>
                <Check size={14} />
                Live Socket.IO stream
              </span>
              <span>
                <Check size={14} />
                SSRF-safe replay
              </span>
            </div>
          </div>

          <div className="hero-visual-enter">
            <HeroNetwork />
          </div>
        </section>

        <section className="landing-band" id="features">
          <Reveal className="section-head">
            <div className="band-label">THE ESSENTIALS</div>
            <h2>Everything you need to debug async integrations.</h2>
            <p>
              Stop tailing blind logs or triggering live payments just to verify a webhook handler.
            </p>
          </Reveal>

          <div className="feature-grid">
            <Reveal as="article" delay={0} className="feature-card">
              <div className="feature-icon">
                <Layers3 size={18} />
              </div>
              <h3>Capture the whole request</h3>
              <p>
                Headers, query parameters, raw body bytes, parsed JSON, source IP, and timing stay
                together with configurable retention.
              </p>
              <div className="feature-meta">
                <span>Raw body</span>
                <span>·</span>
                <span>Parsed JSON</span>
                <span>·</span>
                <span>Auto-expiry</span>
              </div>
            </Reveal>

            <Reveal as="article" delay={90} className="feature-card">
              <div className="feature-icon">
                <Fingerprint size={18} />
              </div>
              <h3>Verify signatures &amp; shape</h3>
              <p>
                Validate HMAC-SHA256 signatures against the exact raw body and assert required JSON
                dot-paths without dropping invalid payloads.
              </p>
              <div className="feature-meta">
                <span>HMAC-SHA256</span>
                <span>·</span>
                <span>Dot-path rules</span>
                <span>·</span>
                <span>Event timeline</span>
              </div>
            </Reveal>

            <Reveal as="article" delay={180} className="feature-card">
              <div className="feature-icon">
                <RotateCcw size={18} />
              </div>
              <h3>Replay with full context</h3>
              <p>
                Re-send any captured webhook or batch-replay failed deliveries with idempotency
                keys, automatic retries, and attempt history.
              </p>
              <div className="feature-meta">
                <span>Idempotency keys</span>
                <span>·</span>
                <span>3 retries</span>
                <span>·</span>
                <span>Batch replay</span>
              </div>
            </Reveal>
          </div>
        </section>

        <section id="workflow" className="workflow">
          <Reveal>
            <div className="band-label">A SMALLER DEBUG LOOP</div>
            <h2>
              From request to answer
              <br />
              without switching tools.
            </h2>
            <p className="workflow-sub">
              Point Stripe, GitHub, or any local script at HookLab and watch every event land live.
            </p>
            <Link to="/register" className="button primary cta-arrow">
              Create your first endpoint
              <ArrowRight size={15} />
            </Link>
          </Reveal>

          <ol>
            <Reveal as="li" delay={60}>
              <span>01</span>
              <div>
                <b>Create a receiver endpoint</b>
                <p>
                  Get a unique ingestion URL and optionally enable HMAC signature verification,
                  payload validation rules, and a default replay destination.
                </p>
              </div>
            </Reveal>
            <Reveal as="li" delay={140}>
              <span>02</span>
              <div>
                <b>Send or forward webhooks</b>
                <p>
                  Point your provider or local curl test at the receiver URL. Events stream straight
                  into your inspector over Socket.IO.
                </p>
              </div>
            </Reveal>
            <Reveal as="li" delay={220}>
              <span>03</span>
              <div>
                <b>Inspect, compare, and replay</b>
                <p>
                  Diff two captured payloads side-by-side, check signature failures, and replay
                  events to your destination with full attempt logs.
                </p>
              </div>
            </Reveal>
          </ol>
        </section>

        <Reveal as="section" className="cta-band">
          <div>
            <h2>Ready to see every webhook clearly?</h2>
            <p>Spin up your workspace and start capturing requests in under a minute.</p>
          </div>
          <Link to="/register" className="button primary large cta-arrow">
            Create free workspace
            <ArrowRight size={16} />
          </Link>
        </Reveal>
      </main>

      <footer className="landing-footer">
        <Link className="brand" to="/">
          <span className="brand-mark">
            <Webhook size={14} />
          </span>
          <span>hooklab</span>
        </Link>
        <span>Built for developers debugging the requests behind the scenes.</span>
        <Link className="text-link" to="/register">
          Get started
          <ArrowRight size={14} />
        </Link>
      </footer>
    </div>
  );
}

function Auth({ mode }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const auth = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const isRegister = mode === 'register';
  useDocumentTitle(isRegister ? 'Create account' : 'Sign in');

  useEffect(() => {
    setError('');
  }, [mode]);

  if (auth.loading) {
    return (
      <div className="boot-screen">
        <Spinner label="Restoring session…" />
      </div>
    );
  }
  if (auth.user) return <Navigate to="/dashboard" replace />;

  function switchMode(next) {
    if (next === mode) return;
    setError('');
    navigate(next === 'register' ? '/register' : '/login', {
      replace: true,
      state: location.state,
    });
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (isRegister) {
        await auth.register({ name: name.trim(), email: email.trim(), password });
        toast.success('Workspace created.');
      } else {
        await auth.login({ email: email.trim(), password });
        toast.success('Welcome back.');
      }
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-left">
        <Link className="brand" to="/">
          <span className="brand-mark">
            <Webhook size={16} />
          </span>
          <span>hooklab</span>
        </Link>

        <div className="auth-box">
          <div className="eyebrow">WEBHOOK WORKSPACE</div>
          <h1>{isRegister ? 'Start with a clean slate.' : 'Good to have you back.'}</h1>
          <p>
            {isRegister
              ? 'Create your workspace and configure your first webhook receiver URL.'
              : 'Sign in to continue inspecting your webhook streams and deliveries.'}
          </p>

          <div className="auth-switch" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={!isRegister}
              className={!isRegister ? 'selected' : ''}
              onClick={() => switchMode('login')}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRegister}
              className={isRegister ? 'selected' : ''}
              onClick={() => switchMode('register')}
            >
              Create account
            </button>
          </div>

          <ErrorBlock error={error} />

          <form className="form-stack" onSubmit={submit} style={{ marginTop: error ? 14 : 0 }}>
            {isRegister && (
              <label className="field">
                <span>Name</span>
                <input
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  minLength={2}
                  maxLength={100}
                  required
                  placeholder="Your name"
                />
              </label>
            )}

            <label className="field">
              <span>Email</span>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@company.com"
              />
            </label>

            <label className="field">
              <span>Password</span>
              <div className="password-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={isRegister ? 8 : 1}
                  maxLength={128}
                  required
                  placeholder={isRegister ? 'At least 8 characters' : 'Your password'}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            <Button kind="primary" type="submit" className="full-width" disabled={busy}>
              {busy ? 'One moment…' : isRegister ? 'Create account' : 'Sign in'}
              <ArrowRight size={16} />
            </Button>
          </form>

          <div className="auth-footnote">
            <LockKeyhole size={14} />
            <span>Your session stays signed in securely on this device.</span>
          </div>
        </div>

        <div className="auth-bottom">
          <span>Capture · Inspect · Replay</span>
          <Link to="/">
            Back to HookLab
            <ChevronRight size={13} />
          </Link>
        </div>
      </div>

      <div className="auth-right" aria-hidden="true">
        <div className="auth-art">
          <div className="art-kicker">
            <span>REQUEST INSPECTOR</span>
            <span>LIVE</span>
          </div>
          <div className="art-heading">
            Know what
            <br />
            arrived.
          </div>
          <div className="art-path">
            <MethodBadge method="POST" />
            <code>/hooks/stripe-billing</code>
            <Badge tone="good">200 OK</Badge>
          </div>
          <div className="art-code">
            <JsonBlock
              value={{
                event: 'invoice.paid',
                data: {
                  amount: 4900,
                  currency: 'usd',
                  customer: 'cus_R9m2kP7x',
                },
              }}
            />
          </div>
          <div className="art-timeline">
            <div>
              <i className="timeline-dot good" />
              <b>Request received</b>
              <span>18 ms</span>
            </div>
            <div>
              <i className="timeline-dot good" />
              <b>Signature verified</b>
              <span>HMAC-SHA256</span>
            </div>
            <div>
              <i className="timeline-dot" />
              <b>Ready for replay</b>
              <span>now</span>
            </div>
          </div>
          <div className="art-footer">
            Every payload, header, signature check, and delivery attempt in one place.
          </div>
        </div>
      </div>
    </div>
  );
}

function NotFound() {
  const { user } = useAuth();
  const location = useLocation();
  useDocumentTitle('Page not found');

  const content = (
    <div className="not-found-wrap">
      <div className="not-found-card">
        <div className="not-found-code">404</div>
        <h1>This route isn’t here.</h1>
        <p>
          The page you tried to open doesn’t exist or may have moved. Check the URL or head back to
          your workspace.
        </p>
        <div className="not-found-path" title={location.pathname}>
          {location.pathname}
        </div>
        <div className="not-found-actions">
          <Link className="button primary" to={user ? '/dashboard' : '/'}>
            <ArrowLeft size={15} />
            {user ? 'Back to endpoints' : 'Back to home'}
          </Link>
          {user && (
            <Link className="button secondary" to="/settings">
              Account
            </Link>
          )}
        </div>
      </div>
    </div>
  );

  if (user) {
    return <Shell title="Not found">{content}</Shell>;
  }

  return (
    <div className="not-found-standalone">
      <header className="landing-nav" style={{ padding: '0 32px' }}>
        <Link className="brand" to="/">
          <span className="brand-mark">
            <Webhook size={16} />
          </span>
          <span>hooklab</span>
        </Link>
        <Link className="button secondary small" to="/login">
          Sign in
        </Link>
      </header>
      {content}
    </div>
  );
}

export default function App() {
  return (
    <Suspense
      fallback={
        <div className="boot-screen">
          <Spinner label="Loading…" />
        </div>
      }
    >
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Auth mode="login" />} />
        <Route path="/register" element={<Auth mode="register" />} />
        <Route
          path="/dashboard"
          element={
            <Protected>
              <Dashboard />
            </Protected>
          }
        />
        <Route
          path="/endpoints/:id"
          element={
            <Protected>
              <EndpointPage />
            </Protected>
          }
        />
        <Route
          path="/settings"
          element={
            <Protected>
              <Settings />
            </Protected>
          }
        />
        <Route
          path="/admin"
          element={
            <Protected admin>
              <Admin />
            </Protected>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
