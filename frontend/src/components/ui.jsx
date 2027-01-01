import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export function Button({ children, kind = 'secondary', size = '', className = '', ...props }) {
  return <button className={`button ${kind} ${size} ${className}`} {...props}>{children}</button>;
}
export function IconButton({ label, children, ...props }) {
  return <button className="icon-button" aria-label={label} title={label} {...props}>{children}</button>;
}
export function Badge({ children, tone = 'neutral' }) { return <span className={`badge ${tone}`}>{children}</span>; }
export function Spinner({ label = 'Loading' }) { return <span className="spinner-wrap"><i className="spinner" />{label}</span>; }
export function Empty({ title, text, action }) { return <div className="empty"><div className="empty-mark">⌁</div><h3>{title}</h3><p>{text}</p>{action}</div>; }
export function Modal({ open, title, description, children, footer, onClose, width = 'normal' }) {
  useEffect(() => {
    if (!open) return undefined;
    const key = (event) => { if (event.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, onClose]);
  if (!open) return null;
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose?.()}><section className={`modal ${width}`} role="dialog" aria-modal="true" aria-labelledby="modal-title"><header className="modal-head"><div><h2 id="modal-title">{title}</h2>{description && <p>{description}</p>}</div><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></header><div className="modal-body">{children}</div>{footer && <footer className="modal-foot">{footer}</footer>}</section></div>;
}
export function Field({ label, hint, children }) { return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>; }
export function ErrorBlock({ error }) { return error ? <div className="error-block" role="alert">{error}</div> : null; }
export function Copy({ value, children = 'Copy' }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(value || ''); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch { setCopied(false); } };
  return <button className="copy-button" onClick={copy} type="button">{copied ? 'Copied' : children}</button>;
}
export function JsonBlock({ value }) {
  return <pre className="json-block">{typeof value === 'string' ? value : JSON.stringify(value ?? null, null, 2)}</pre>;
}
export function time(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
export function relative(value) {
  if (!value) return 'Never';
  const delta = new Date(value).getTime() - Date.now();
  const units = [['day', 86400000], ['hour', 3600000], ['minute', 60000]];
  for (const [unit, ms] of units) if (Math.abs(delta) >= ms) return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(Math.round(delta / ms), unit);
  return 'Just now';
}
export function shortId(value = '') { return String(value).slice(-8); }
