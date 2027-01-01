import { useEffect, useState } from 'react';
import {
  CircleHelp,
  Clipboard,
  Database,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../state/auth.jsx';
import { Badge, Button, Copy, PageHeader, statusTone, time } from '../components/ui.jsx';
import { Shell } from '../components/shell.jsx';

const EXAMPLE_PAYLOAD = `{
  "type": "example.created",
  "data": { "id": "123" }
}`;

export function Settings() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [health, setHealth] = useState(null);
  const [checking, setChecking] = useState(false);

  async function refresh() {
    setChecking(true);
    try {
      const r = await api.health();
      setHealth(r?.data ?? r);
    } catch {
      setHealth({
        status: 'offline',
        checks: { mongodb: { status: 'down' }, redis: { status: 'down' } },
        timestamp: new Date().toISOString(),
      });
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function signOut() {
    await logout();
    navigate('/login');
  }

  const checks = health?.checks || {};

  return (
    <Shell title="Account">
      <div className="page-wrap settings-page">
        <PageHeader
          eyebrow="ACCOUNT"
          title="Your workspace"
          description="Account identity, browser session security, and live API readiness."
        />

        <div className="settings-grid">
          <section className="settings-card">
            <header className="card-heading">
              <span className="card-icon">
                <UserRound size={17} />
              </span>
              <div>
                <h2>Profile</h2>
                <p>Identity associated with this HookLab account.</p>
              </div>
            </header>

            <div className="profile-list">
              <div>
                <span>Name</span>
                <b>{user?.name || '—'}</b>
              </div>
              <div>
                <span>Email</span>
                <b className="copy-row">
                  <span>{user?.email || '—'}</span>
                  {user?.email && <Copy value={user.email}>Copy</Copy>}
                </b>
              </div>
              <div>
                <span>Account ID</span>
                <b className="copy-row mono">
                  <span>{user?.id || '—'}</span>
                  {user?.id && <Copy value={user.id}>Copy</Copy>}
                </b>
              </div>
              <div>
                <span>Role</span>
                <Badge tone={user?.role === 'admin' ? 'info' : 'neutral'}>
                  {user?.role || 'user'}
                </Badge>
              </div>
            </div>

            <div className="settings-note">
              <CircleHelp size={15} />
              <span>Profile editing and password changes are not yet exposed by the API.</span>
            </div>
          </section>

          <section className="settings-card">
            <header className="card-heading">
              <span className="card-icon">
                <ShieldCheck size={17} />
              </span>
              <div>
                <h2>Session security</h2>
                <p>How authentication is protected in this browser.</p>
              </div>
            </header>

            <div className="security-callout">
              <div className="secure-icon">
                <KeyRound size={15} />
              </div>
              <div>
                <b>Short-lived access token</b>
                <p>
                  Access tokens stay strictly in memory. Session renewal uses an HttpOnly refresh
                  cookie that client-side JavaScript cannot read.
                </p>
              </div>
              <Badge tone="good">ACTIVE</Badge>
            </div>

            <div className="signout-row">
              <div>
                <b>Sign out of this browser</b>
                <p>Revokes your current refresh token and clears its cookie.</p>
              </div>
              <Button kind="danger" onClick={signOut}>
                <LogOut size={14} />
                Sign out
              </Button>
            </div>
          </section>

          <section className="settings-card system-card">
            <header className="card-heading">
              <span className="card-icon">
                <Database size={17} />
              </span>
              <div>
                <h2>API and storage</h2>
                <p>Live readiness probe from GET /health/ready.</p>
              </div>
              <Button size="small" onClick={refresh} loading={checking}>
                {!checking && <RefreshCw size={13} />}
                {checking ? 'Checking…' : 'Refresh'}
              </Button>
            </header>

            <div className="health-grid">
              <div>
                <span>API readiness</span>
                <Badge tone={statusTone(health?.status || 'checking')}>
                  {health?.status || 'checking'}
                </Badge>
              </div>
              <div>
                <span>MongoDB</span>
                <Badge tone={statusTone(checks.mongodb?.status || 'checking')}>
                  {checks.mongodb?.status || 'checking'}
                </Badge>
              </div>
              <div>
                <span>Redis</span>
                <Badge tone={statusTone(checks.redis?.status || 'checking')}>
                  {checks.redis?.status || 'checking'}
                </Badge>
              </div>
              <div>
                <span>Last checked</span>
                <b>{health?.timestamp ? time(health.timestamp) : '—'}</b>
              </div>
            </div>

            <div className="settings-note">
              <CircleHelp size={15} />
              <span>
                This readiness check verifies API, MongoDB, and Redis connectivity. It does not
                report whether the separate BullMQ worker process is running.
              </span>
            </div>
          </section>

          <section className="settings-card help-card">
            <header className="card-heading">
              <span className="card-icon">
                <Clipboard size={17} />
              </span>
              <div>
                <h2>Using your endpoints</h2>
                <p>Send any HTTP request to an endpoint receiver URL.</p>
              </div>
            </header>

            <div className="code-example">
              <div className="code-example-head">
                <div>
                  <span>POST</span>/hooks/&lt;your-endpoint-slug&gt;
                </div>
                <Copy value={EXAMPLE_PAYLOAD}>Copy JSON</Copy>
              </div>
              <pre>{EXAMPLE_PAYLOAD}</pre>
            </div>

            <p className="muted">
              When signature verification is enabled, compute HMAC-SHA256 over the exact raw
              request body bytes using the one-time secret shown when creating or rotating the
              endpoint.
            </p>
          </section>
        </div>
      </div>
    </Shell>
  );
}
