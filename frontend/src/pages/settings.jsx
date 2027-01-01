import { CircleHelp, LogOut, ShieldCheck, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../state/auth.jsx';
import { Badge, Button, Copy, PageHeader, Panel, PanelFooter, PanelHeader } from '../components/ui.jsx';
import { Shell } from '../components/shell.jsx';

export function Settings() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function signOut() {
    await logout();
    navigate('/login');
  }

  return (
    <Shell title="Account">
      <div className="page-wrap settings-page">
        <PageHeader
          title="Account"
          description="Your profile details and current browser session."
        />

        <div className="settings-grid">
          <Panel>
            <PanelHeader className="keep-row" title="Profile" right={<UserRound size={15} className="muted" aria-hidden="true" />} />
            <div style={{ padding: '4px 16px 14px' }}>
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
                    {user?.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : 'User'}
                  </Badge>
                </div>
              </div>
            </div>
            <PanelFooter
              left={
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <CircleHelp size={13} aria-hidden="true" />
                  Profile editing and password changes aren&apos;t available yet.
                </span>
              }
            />
          </Panel>

          <Panel>
            <PanelHeader
              className="keep-row"
              title="Session"
              statusDot="ready"
              right={<ShieldCheck size={15} className="muted" aria-hidden="true" />}
            />
            <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="session-summary-row">
                <div>
                  <b>Signed in</b>
                  <p>Your session is active and stays protected on this browser.</p>
                </div>
                <Badge tone="good">Active</Badge>
              </div>

              <div className="signout-row" style={{ paddingTop: 12, marginTop: 0 }}>
                <div>
                  <b>Sign out of this browser</b>
                  <p>Ends your current session on this device.</p>
                </div>
                <Button onClick={signOut}>
                  <LogOut size={14} />
                  Sign out
                </Button>
              </div>
            </div>
            <PanelFooter left="Active on this device" />
          </Panel>
        </div>
      </div>
    </Shell>
  );
}
