import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Modal } from '../ui/Modal.jsx';
import { Button } from '../ui/Button.jsx';

const RULE_TYPES = ['string', 'number', 'boolean', 'object', 'array'];

function emptyRule() {
  return { field: '', type: 'string', required: true, enumText: '' };
}

export function EndpointModal({ open, onClose, initialEndpoint = null, onSubmit, submitting = false }) {
  const isEdit = Boolean(initialEndpoint);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [sigEnabled, setSigEnabled] = useState(false);
  const [sigHeader, setSigHeader] = useState('x-webhook-signature');
  const [retentionDays, setRetentionDays] = useState(30);
  const [rules, setRules] = useState([]);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    setFormError('');
    if (initialEndpoint) {
      setName(initialEndpoint.name || '');
      setDescription(initialEndpoint.description || '');
      setDestinationUrl(initialEndpoint.destinationUrl || '');
      setSigEnabled(Boolean(initialEndpoint.signatureConfig?.enabled));
      setSigHeader(initialEndpoint.signatureConfig?.headerName || 'x-webhook-signature');
      setRetentionDays(initialEndpoint.retentionDays ?? 30);
      setRules(
        (initialEndpoint.validationRules || []).map((r) => ({
          field: r.field || '',
          type: r.type || 'string',
          required: r.required !== false,
          enumText: Array.isArray(r.enum) ? r.enum.join(', ') : '',
        }))
      );
    } else {
      setName('');
      setDescription('');
      setDestinationUrl('');
      setSigEnabled(false);
      setSigHeader('x-webhook-signature');
      setRetentionDays(30);
      setRules([]);
    }
  }, [open, initialEndpoint]);

  function updateRule(idx, patch) {
    setRules((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  function handleSave(e) {
    e.preventDefault();
    setFormError('');
    if (!name.trim()) {
      setFormError('Endpoint name is required.');
      return;
    }

    const trimmedDest = destinationUrl.trim();
    if (trimmedDest) {
      try {
        const parsed = new URL(trimmedDest);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          setFormError('Destination URL must use http:// or https://.');
          return;
        }
      } catch {
        setFormError('Destination URL must be a valid URL.');
        return;
      }
    }

    const cleanedRules = [];
    for (const r of rules) {
      const field = r.field.trim();
      if (!field) continue;
      const rule = {
        field,
        type: r.type,
        required: Boolean(r.required),
      };
      if (r.enumText && r.enumText.trim()) {
        rule.enum = r.enumText
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean);
      }
      cleanedRules.push(rule);
    }

    const payload = {
      name: name.trim(),
      description: description.trim(),
      destinationUrl: trimmedDest || null,
      signatureConfig: {
        enabled: sigEnabled,
        headerName: (sigHeader.trim() || 'x-webhook-signature').toLowerCase(),
      },
      validationRules: cleanedRules,
      retentionDays: Math.min(90, Math.max(1, Number(retentionDays) || 30)),
    };

    onSubmit(payload);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit endpoint' : 'Create webhook endpoint'}
      description={
        isEdit
          ? 'Changes invalidate the Redis endpoint cache immediately.'
          : 'A unique ingestion URL and encrypted HMAC secret will be generated.'
      }
      maxWidth="max-w-2xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" loading={submitting} onClick={handleSave}>
            {isEdit ? 'Save changes' : 'Create endpoint'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSave} className="space-y-5">
        {formError && (
          <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {formError}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="ep-name" className="block text-xs font-medium text-slate-300 mb-1.5">
              Name <span className="text-rose-400">*</span>
            </label>
            <input
              id="ep-name"
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Stripe Payments (Staging)"
              className="w-full rounded-lg border border-[#2b374d] bg-[#090c12] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="ep-desc" className="block text-xs font-medium text-slate-300 mb-1.5">
              Description
            </label>
            <input
              id="ep-desc"
              type="text"
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Captures checkout and invoice events for local testing"
              className="w-full rounded-lg border border-[#2b374d] bg-[#090c12] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="ep-dest" className="block text-xs font-medium text-slate-300 mb-1.5">
              Default replay destination URL
            </label>
            <input
              id="ep-dest"
              type="url"
              value={destinationUrl}
              onChange={(e) => setDestinationUrl(e.target.value)}
              placeholder="https://staging.example.com/webhooks/stripe"
              className="w-full rounded-lg border border-[#2b374d] bg-[#090c12] px-3 py-2 font-mono text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Optional. SSRF-validated target used as default when replaying events.
            </p>
          </div>
        </div>

        {/* Signature Verification */}
        <div className="rounded-lg border border-[#1e2736] bg-[#0a0d14] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-200">HMAC-SHA256 Signature Verification</p>
              <p className="text-[11px] text-slate-500">
                Verify incoming requests against this endpoint&apos;s secret. Invalid requests are still captured.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={sigEnabled}
                onChange={(e) => setSigEnabled(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-[#1e293b] border border-[#2b374d] rounded-full peer peer-checked:bg-emerald-500/80 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-transform peer-checked:after:translate-x-4" />
            </label>
          </div>
          {sigEnabled && (
            <div className="grid sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label htmlFor="ep-sig-header" className="block text-[11px] text-slate-400 mb-1">
                  Signature header name
                </label>
                <input
                  id="ep-sig-header"
                  type="text"
                  value={sigHeader}
                  onChange={(e) => setSigHeader(e.target.value)}
                  placeholder="x-webhook-signature"
                  className="w-full rounded-md border border-[#2b374d] bg-[#090c12] px-2.5 py-1.5 font-mono text-xs text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ep-retention" className="block text-[11px] text-slate-400 mb-1">
                  Event retention (days)
                </label>
                <input
                  id="ep-retention"
                  type="number"
                  min={1}
                  max={90}
                  value={retentionDays}
                  onChange={(e) => setRetentionDays(e.target.value)}
                  className="w-full rounded-md border border-[#2b374d] bg-[#090c12] px-2.5 py-1.5 font-mono text-xs text-white focus:border-emerald-500 focus:outline-none tabular-nums"
                />
              </div>
            </div>
          )}
          {!sigEnabled && (
            <div className="max-w-[10rem]">
              <label htmlFor="ep-retention" className="block text-[11px] text-slate-400 mb-1">
                Event retention (days, 1–90)
              </label>
              <input
                id="ep-retention"
                type="number"
                min={1}
                max={90}
                value={retentionDays}
                onChange={(e) => setRetentionDays(e.target.value)}
                className="w-full rounded-md border border-[#2b374d] bg-[#090c12] px-2.5 py-1.5 font-mono text-xs text-white focus:border-emerald-500 focus:outline-none tabular-nums"
              />
            </div>
          )}
        </div>

        {/* Payload Validation Rules */}
        <div className="rounded-lg border border-[#1e2736] bg-[#0a0d14] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-200">JSON Payload Validation Rules</p>
              <p className="text-[11px] text-slate-500">
                Dot-path assertions checked on every JSON webhook (e.g. <code className="text-slate-300">data.amount</code>).
              </p>
            </div>
            <Button
              variant="secondary"
              size="xs"
              onClick={() => setRules((prev) => [...prev, emptyRule()])}
            >
              <Plus className="w-3 h-3" />
              Add rule
            </Button>
          </div>

          {rules.length === 0 ? (
            <p className="text-[11px] font-mono text-slate-500 py-1">
              No validation rules configured.
            </p>
          ) : (
            <div className="space-y-2">
              {rules.map((rule, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-center rounded-md border border-[#1e2736] bg-[#090c12] p-2"
                >
                  <input
                    type="text"
                    value={rule.field}
                    onChange={(e) => updateRule(idx, { field: e.target.value })}
                    placeholder="data.event"
                    aria-label="Field path"
                    className="col-span-12 sm:col-span-4 rounded border border-[#2b374d] bg-[#0d1118] px-2 py-1 font-mono text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                  <select
                    value={rule.type}
                    onChange={(e) => updateRule(idx, { type: e.target.value })}
                    aria-label="Field type"
                    className="col-span-5 sm:col-span-2 rounded border border-[#2b374d] bg-[#0d1118] px-2 py-1 font-mono text-xs text-white focus:border-emerald-500 focus:outline-none"
                  >
                    {RULE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={rule.enumText}
                    onChange={(e) => updateRule(idx, { enumText: e.target.value })}
                    placeholder="enum: a, b"
                    aria-label="Allowed enum values"
                    className="col-span-7 sm:col-span-3 rounded border border-[#2b374d] bg-[#0d1118] px-2 py-1 font-mono text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                  <label className="col-span-8 sm:col-span-2 flex items-center gap-1.5 text-[11px] text-slate-300 select-none">
                    <input
                      type="checkbox"
                      checked={rule.required}
                      onChange={(e) => updateRule(idx, { required: e.target.checked })}
                      className="rounded border-[#2b374d] bg-[#0d1118] accent-emerald-500"
                    />
                    req
                  </label>
                  <button
                    type="button"
                    onClick={() => setRules((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove rule"
                    className="col-span-4 sm:col-span-1 flex justify-end p-1 text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
