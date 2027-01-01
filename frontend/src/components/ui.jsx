import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Copy as CopyIcon,
  Inbox,
  Search,
  X,
} from 'lucide-react';

export function Button({
  children,
  kind = 'secondary',
  size = '',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  const classes = ['button', kind, size, loading ? 'is-loading' : '', className]
    .filter(Boolean)
    .join(' ');
  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <i className="spinner button-spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function IconButton({ label, children, className = '', type = 'button', ...props }) {
  return (
    <button
      type={type}
      className={`icon-button ${className}`.trim()}
      aria-label={label}
      title={label}
      {...props}
    >
      {children}
    </button>
  );
}

export function Badge({ children, tone = 'neutral', className = '' }) {
  return <span className={`badge ${tone} ${className}`.trim()}>{children}</span>;
}

export function MethodBadge({ method = 'POST' }) {
  const upper = String(method).toUpperCase();
  const key = upper.toLowerCase();
  return <span className={`method method-${key}`}>{upper}</span>;
}

export function Spinner({ label = 'Loading' }) {
  return (
    <span className="spinner-wrap" role="status" aria-live="polite">
      <i className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function SkeletonList({ rows = 3 }) {
  return (
    <div className="skeleton-list" aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div className="skeleton-row" key={i}>
          <span className="skeleton" style={{ height: 18, width: '70%' }} />
          <span className="skeleton" style={{ height: 14, width: '85%' }} />
          <span className="skeleton" style={{ height: 22, width: '60%', justifySelf: 'end' }} />
        </div>
      ))}
    </div>
  );
}

export function Empty({ icon: Icon = Inbox, title, text, action }) {
  return (
    <div className="empty">
      <div className="empty-mark">
        <Icon size={19} aria-hidden="true" />
      </div>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function Modal({ open, title, description, children, footer, onClose, width = 'normal' }) {
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose?.()}
    >
      <section
        className={`modal ${width}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
      >
        <header className="modal-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description && <p id={descId}>{description}</p>}
          </div>
          <IconButton label="Close dialog" onClick={onClose}>
            <X size={18} />
          </IconButton>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </section>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmKind = 'danger',
  busy = false,
  onConfirm,
  onClose,
  children,
}) {
  return (
    <Modal
      open={open}
      title={title}
      description={description}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button kind={confirmKind} onClick={onConfirm} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}

export function PageHeader({ eyebrow, title, description, aside, className = '' }) {
  return (
    <div className={`page-heading ${aside ? 'heading-row' : ''} ${className}`.trim()}>
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {aside}
    </div>
  );
}

export function StatCard({ label, value, detail, icon: Icon }) {
  const display = typeof value === 'number' ? value.toLocaleString() : value;
  return (
    <div className="stat-card">
      <div className="stat-label">
        <span>{label}</span>
        {Icon && <Icon size={14} aria-hidden="true" />}
      </div>
      <strong>{display}</strong>
      {detail && <span>{detail}</span>}
    </div>
  );
}

export function Tabs({ items, activeId, onChange, label = 'Sections', className = '' }) {
  return (
    <div className={`tabs ${className}`.trim()} role="tablist" aria-label={label}>
      {items.map((item) => {
        const selected = item.id === activeId;
        return (
          <button
            type="button"
            role="tab"
            key={item.id}
            aria-selected={selected}
            className={selected ? 'selected' : ''}
            onClick={() => onChange(item.id)}
          >
            {item.label}
            {item.count != null && item.count !== false && (
              <span>{typeof item.count === 'number' ? item.count.toLocaleString() : item.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Select({
  value,
  onChange,
  options = [],
  placeholder = 'Select…',
  ariaLabel,
  size = 'normal',
  className = '',
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef(null);
  const listboxId = useId();

  const normalized = useMemo(
    () =>
      options.map((opt) =>
        typeof opt === 'object' ? { value: String(opt.value), label: opt.label } : { value: String(opt), label: String(opt) }
      ),
    [options]
  );

  const selectedIndex = normalized.findIndex((opt) => opt.value === String(value ?? ''));
  const selected = selectedIndex >= 0 ? normalized[selectedIndex] : null;

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  function openMenu() {
    if (disabled) return;
    setOpen(true);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
  }

  function handleKeyDown(event) {
    if (disabled) return;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        openMenu();
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % normalized.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + normalized.length) % normalized.length);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActiveIndex(normalized.length - 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const chosen = normalized[activeIndex];
      if (chosen) {
        onChange(chosen.value);
        setOpen(false);
      }
    }
  }

  return (
    <div
      ref={rootRef}
      className={`ui-select ${size === 'compact' ? 'compact' : ''} ${open ? 'open' : ''} ${className}`.trim()}
    >
      <button
        type="button"
        className="ui-select-trigger"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
      >
        <span className={`ui-select-value ${selected ? '' : 'placeholder'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown size={14} className="ui-select-chevron" aria-hidden="true" />
      </button>

      {open && (
        <ul id={listboxId} className="ui-select-menu" role="listbox" aria-label={ariaLabel}>
          {normalized.map((opt, idx) => {
            const isSelected = idx === selectedIndex;
            const isFocused = idx === activeIndex;
            return (
              <li
                key={`${opt.value}-${idx}`}
                role="option"
                aria-selected={isSelected}
                className={`ui-select-option ${isSelected ? 'selected' : ''} ${isFocused ? 'focused' : ''}`.trim()}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseDown={(event) => {
                  event.preventDefault();
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                <span>{opt.label}</span>
                {isSelected && <Check size={13} aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function ErrorBlock({ error }) {
  if (!error) return null;
  return (
    <div className="error-block" role="alert">
      <CircleAlert size={15} aria-hidden="true" />
      <span>{error}</span>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…', label = 'Search' }) {
  return (
    <label className="search-box">
      <Search size={15} aria-hidden="true" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
      />
      {value && (
        <button
          type="button"
          className="search-clear"
          onClick={() => onChange('')}
          aria-label="Clear search"
        >
          <X size={13} />
        </button>
      )}
    </label>
  );
}

export function Copy({ value, children = 'Copy', className = '' }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(value || '');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      className={`copy-button ${copied ? 'copied' : ''} ${className}`.trim()}
      onClick={handleCopy}
      type="button"
      aria-label={copied ? 'Copied to clipboard' : `Copy ${typeof children === 'string' ? children : 'value'}`}
    >
      {copied ? <Check size={12} aria-hidden="true" /> : <CopyIcon size={12} aria-hidden="true" />}
      <span>{copied ? 'Copied' : children}</span>
    </button>
  );
}

function tokenizeJson(text) {
  const parts = [];
  const regex =
    /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    let cls = 'json-num';
    if (token.startsWith('"')) {
      cls = token.endsWith(':') ? 'json-key' : 'json-str';
    } else if (token === 'true' || token === 'false') {
      cls = 'json-bool';
    } else if (token === 'null') {
      cls = 'json-null';
    }
    parts.push(
      <span key={key++} className={cls}>
        {token}
      </span>
    );
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export function JsonBlock({ value }) {
  const { text, isJson } = useMemo(() => {
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        return { text: JSON.stringify(parsed, null, 2), isJson: true };
      } catch {
        return { text: value, isJson: false };
      }
    }
    return { text: JSON.stringify(value ?? null, null, 2), isJson: true };
  }, [value]);

  const content = useMemo(() => (isJson ? tokenizeJson(text) : text), [text, isJson]);
  return <pre className="json-block">{content}</pre>;
}

export function Pagination({ page, pages, onPage }) {
  if (pages <= 1) return null;
  return (
    <div className="pagination">
      <span>
        Page {page} of {pages}
      </span>
      <div>
        <Button size="small" disabled={page <= 1} onClick={() => onPage(Math.max(1, page - 1))}>
          <ChevronLeft size={14} />
          Previous
        </Button>
        <Button size="small" disabled={page >= pages} onClick={() => onPage(Math.min(pages, page + 1))}>
          Next
          <ChevronRight size={14} />
        </Button>
      </div>
    </div>
  );
}

export function statusTone(status) {
  if (['valid', 'succeeded', 'good', 'ready', 'up'].includes(status)) return 'good';
  if (['invalid', 'failed', 'error', 'down', 'offline'].includes(status)) return 'bad';
  if (['queued', 'in_progress', 'missing', 'degraded', 'checking'].includes(status)) return 'warn';
  return 'neutral';
}

export function time(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? '—'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function relative(value) {
  if (!value) return 'Never';
  const delta = new Date(value).getTime() - Date.now();
  const units = [
    ['day', 86400000],
    ['hour', 3600000],
    ['minute', 60000],
  ];
  for (const [unit, ms] of units) {
    if (Math.abs(delta) >= ms) {
      return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(
        Math.round(delta / ms),
        unit
      );
    }
  }
  return 'Just now';
}

export function formatUptime(seconds) {
  if (seconds == null || Number.isNaN(seconds)) return '—';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    return `${days}d ${hrs % 24}h`;
  }
  return `${hrs}h ${mins}m`;
}

export function shortId(value = '') {
  return String(value).slice(-8);
}
