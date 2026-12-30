import { useEffect, useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import { Modal } from '../ui/Modal.jsx';
import { Button } from '../ui/Button.jsx';
import { generateIdempotencyKey, shortId } from '../../lib/format.js';

export function ReplayModal({ open, onClose, event, defaultTargetUrl, onConfirm, submitting }) {
  const [targetUrl, setTargetUrl] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !event) return;
    setTargetUrl(defaultTargetUrl || '');
    setIdempotencyKey(generateIdempotencyKey(event.id));
    setError('');
  }, [open, event, defaultTargetUrl]);

  function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const trimmed = targetUrl.trim();
    if (!trimmed) {
      setError('A target URL is required to replay this webhook.');
      return;
    }
    try {
      const u = new URL(trimmed);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        setError('Target URL must use http:// or https://.');
        return;
      }
    } catch {
      setError('Enter a valid URL (e.g. https://staging.example.com/webhooks).');
      return;
    }

    onConfirm({ targetUrl: trimmed, idempotencyKey: idempotencyKey.trim() || undefined });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Replay webhook event"
      description={event ? `Event #${shortId(event.id, 12)} · ${event.method} ${event.path}` : ''}
      maxWidth="max-w-lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" loading={submitting} onClick={handleSubmit}>
            <Send className="w-3.5 h-3.5" />
            Queue replay
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="replay-url" className="block text-xs font-medium text-slate-300 mb-1.5">
            Target URL <span className="text-rose-400">*</span>
          </label>
          <input
            id="replay-url"
            type="url"
            required
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            placeholder="https://staging.example.com/webhooks/handler"
            className="w-full rounded-lg border border-[#2b374d] bg-[#090c12] px-3 py-2 font-mono text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            The backend enforces SSRF protection and retries failed deliveries with exponential backoff (max 3 attempts).
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="replay-idem" className="text-xs font-medium text-slate-300">
              Idempotency-Key
            </label>
            <button
              type="button"
              onClick={() => event && setIdempotencyKey(generateIdempotencyKey(event.id))}
              className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 hover:text-emerald-300"
            >
              <RefreshCw className="w-3 h-3" />
              Regenerate
            </button>
          </div>
          <input
            id="replay-idem"
            type="text"
            value={idempotencyKey}
            onChange={(e) => setIdempotencyKey(e.target.value)}
            className="w-full rounded-lg border border-[#2b374d] bg-[#090c12] px-3 py-2 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Prevents duplicate replay jobs if clicked or retried twice.
          </p>
        </div>
      </form>
    </Modal>
  );
}
