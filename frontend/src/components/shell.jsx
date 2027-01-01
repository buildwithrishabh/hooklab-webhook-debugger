import { useEffect, useState } from 'react';
import { Activity, ArrowUpRight, Boxes, CircleHelp, Command, LogOut, Menu, Settings2, Shield, Webhook, X } from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../state/auth.jsx';
import { healthUrl } from '../lib/api.js';

export function Shell({ children, title, actions }) {
  const { user, isAdmin, logout } = useAuth();
  const [mobile, setMobile] = useState(false);
  const [health, setHealth] = useState('checking');
  const navigate = useNavigate();
  useEffect(() => {
    let live = true;
    const load = () => fetch(healthUrl(), { credentials: 'include' }).then((r) => { if (live) setHealth(r.ok ? 'ready' : 'degraded'); }).catch(() => live && setHealth('offline'));
    load(); const timer = setInterval(load, 30000);
    return () => { live = false; clearInterval(timer); };
  }, []);
  async function signOut() { await logout(); navigate('/login'); }
  const link = ({ isActive }) => `nav-link${isActive ? ' active' : ''}`;
  const nav = <><div className="side-brand"><NavLink to="/dashboard" onClick={() => setMobile(false)} className="brand"><span className="brand-mark"><Webhook size={17} /></span><span>hooklab</span><span className="brand-tag">WORKSPACE</span></NavLink><button className="icon-button mobile-close" onClick={() => setMobile(false)} aria-label="Close navigation"><X size={18} /></button></div><nav className="side-nav"><div className="nav-section">WORKSPACE</div><NavLink className={link} to="/dashboard" end onClick={() => setMobile(false)}><Boxes size={16} />Endpoints</NavLink><NavLink className={link} to="/settings" onClick={() => setMobile(false)}><Settings2 size={16} />Account</NavLink>{isAdmin && <><div className="nav-section spaced">OPERATIONS</div><NavLink className={link} to="/admin" onClick={() => setMobile(false)}><Shield size={16} />Admin</NavLink></>}</nav><div className="side-bottom"><div className="health-line"><span className={`health-dot ${health}`} />API {health}</div><div className="account-row"><span className="avatar">{user?.name?.trim()?.[0]?.toUpperCase() || 'U'}</span><span className="account-text"><b>{user?.name || 'Developer'}</b><small>{user?.email}</small></span><button className="icon-button" title="Sign out" aria-label="Sign out" onClick={signOut}><LogOut size={16} /></button></div></div></>;
  return <div className="app-frame"><aside className="sidebar">{nav}</aside>{mobile && <div className="mobile-shade" onClick={() => setMobile(false)}><aside className="sidebar mobile-sidebar" onClick={(e) => e.stopPropagation()}>{nav}</aside></div>}<main className="main-area"><header className="topbar"><div className="top-left"><button className="icon-button mobile-menu" onClick={() => setMobile(true)} aria-label="Open navigation"><Menu size={19} /></button><span className="top-eyebrow">WORKSPACE</span><span className="slash">/</span><span className="top-current">{title}</span></div><div className="top-actions">{actions}<span className="top-health"><Activity size={14} />{health === 'ready' ? 'Systems operational' : health}</span></div></header><div className="page-content">{children}</div><footer className="app-footer"><span>HookLab</span><span>Webhook events, in one place.</span><a href="https://socket.io/docs/v4/" target="_blank" rel="noreferrer">Realtime transport <ArrowUpRight size={12} /></a></footer></main></div>;
}
