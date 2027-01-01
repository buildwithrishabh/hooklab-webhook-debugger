import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Boxes,
  LogOut,
  Menu,
  Settings2,
  Shield,
  Webhook,
  X,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../state/auth.jsx';
import { healthUrl } from '../lib/api.js';
import { IconButton, useDocumentTitle } from './ui.jsx';

const HEALTH_LABELS = {
  checking: 'Checking API…',
  ready: 'API operational',
  degraded: 'API degraded',
  offline: 'API offline',
};

export function Shell({ children, title, actions }) {
  const { user, isAdmin, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [health, setHealth] = useState('checking');
  const drawerRef = useRef(null);
  const menuBtnRef = useRef(null);
  const navigate = useNavigate();
  useDocumentTitle(title);

  useEffect(() => {
    let active = true;
    const poll = () => {
      fetch(healthUrl(), { credentials: 'include' })
        .then((res) => {
          if (active) setHealth(res.ok ? 'ready' : 'degraded');
        })
        .catch(() => {
          if (active) setHealth('offline');
        });
    };
    poll();
    const timer = window.setInterval(poll, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const drawer = drawerRef.current;
    const getFocusable = () =>
      drawer
        ? Array.from(
            drawer.querySelectorAll(
              'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
          ).filter((el) => el.offsetParent !== null)
        : [];

    const focusTimer = window.setTimeout(() => {
      const items = getFocusable();
      (items[0] || drawer)?.focus();
    }, 0);

    const onKey = (e) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        return;
      }
      if (e.key === 'Tab' && drawer) {
        const items = getFocusable();
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
      menuBtnRef.current?.focus();
    };
  }, [mobileOpen]);

  async function handleSignOut() {
    await logout();
    navigate('/login');
  }

  const linkClass = ({ isActive }) => `nav-link${isActive ? ' active' : ''}`;
  const closeMobile = () => setMobileOpen(false);

  const sidebarContent = (
    <>
      <div className="side-brand">
        <NavLink to="/dashboard" onClick={closeMobile} className="brand">
          <span className="brand-mark">
            <Webhook size={16} />
          </span>
          <span>hooklab</span>
          <span className="brand-tag">WS</span>
        </NavLink>
        <IconButton label="Close navigation" className="mobile-close" onClick={closeMobile}>
          <X size={18} />
        </IconButton>
      </div>

      <nav className="side-nav" aria-label="Primary navigation">
        <div className="nav-section">WORKSPACE</div>
        <NavLink className={linkClass} to="/dashboard" end onClick={closeMobile}>
          <Boxes size={16} />
          Endpoints
        </NavLink>
        <NavLink className={linkClass} to="/settings" onClick={closeMobile}>
          <Settings2 size={16} />
          Account
        </NavLink>

        {isAdmin && (
          <>
            <div className="nav-section spaced">OPERATIONS</div>
            <NavLink className={linkClass} to="/admin" onClick={closeMobile}>
              <Shield size={16} />
              Admin
            </NavLink>
          </>
        )}
      </nav>

      <div className="side-bottom">
        <div className="health-line" title={HEALTH_LABELS[health] || health}>
          <span className={`health-dot ${health}`} aria-hidden="true" />
          <span>{HEALTH_LABELS[health] || health}</span>
        </div>

        <div className="account-row">
          <span className="avatar" aria-hidden="true">
            {user?.name?.trim()?.[0]?.toUpperCase() || 'U'}
          </span>
          <span className="account-text">
            <b>{user?.name || 'Developer'}</b>
            <small>{user?.email}</small>
          </span>
          <IconButton label="Sign out" onClick={handleSignOut}>
            <LogOut size={15} />
          </IconButton>
        </div>
      </div>
    </>
  );

  return (
    <div className="app-frame">
      <aside className="sidebar">{sidebarContent}</aside>

      {mobileOpen && (
        <div
          className="mobile-shade"
          role="presentation"
          onMouseDown={(event) => event.target === event.currentTarget && closeMobile()}
        >
          <aside
            ref={drawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation"
            className="sidebar mobile-sidebar"
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      <main className="main-area">
        <header className="topbar">
          <div className="top-left">
            <IconButton
              ref={menuBtnRef}
              label="Open navigation"
              className="mobile-menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={19} />
            </IconButton>
            <span className="top-eyebrow">WORKSPACE</span>
            <span className="slash">/</span>
            <span className="top-current">{title}</span>
          </div>

          <div className="top-actions">
            {actions}
          </div>
        </header>

        {(health === 'offline' || health === 'degraded') && (
          <div className={`mobile-api-banner ${health}`} role="status">
            <Activity size={13} aria-hidden="true" />
            <span>{HEALTH_LABELS[health]}</span>
          </div>
        )}

        <div className="page-content">{children}</div>

        <footer className="app-footer">
          <span>HookLab</span>
          <span>Capture, inspect, and replay webhooks.</span>
          <a href="https://socket.io/docs/v4/" target="_blank" rel="noreferrer">
            Realtime transport
            <ArrowUpRight size={12} />
          </a>
        </footer>
      </main>
    </div>
  );
}
