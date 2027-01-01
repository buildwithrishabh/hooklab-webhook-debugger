import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, ErrorBlock, Field, Modal } from './ui.jsx';

const freshRule = () => ({ field: '', type: 'string', required: true, enumText: '' });
function parseEnum(text) {
  const source = text.trim();
  if (!source) return undefined;
  try {
    const values = JSON.parse(source);
    if (Array.isArray(values)) return values;
  } catch { /* Plain comma-separated text is a convenient string enum. */ }
  return source.split(',').map((value) => value.trim()).filter(Boolean);
}
export function EndpointForm({ open, initial, busy, onClose, onSave }) {
  const [form, setForm] = useState({ name: '', description: '', destinationUrl: '', signatureEnabled: false, headerName: 'x-webhook-signature', retentionDays: 30, rules: [] });
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setError('');
    setForm(initial ? {
      name: initial.name || '', description: initial.description || '', destinationUrl: initial.destinationUrl || '',
      signatureEnabled: Boolean(initial.signatureConfig?.enabled), headerName: initial.signatureConfig?.headerName || 'x-webhook-signature',
      retentionDays: initial.retentionDays ?? 30,
      rules: (initial.validationRules || []).map((r) => ({ field: r.field, type: r.type, required: r.required !== false, enumText: r.enum ? JSON.stringify(r.enum) : '' })),
    } : { name: '', description: '', destinationUrl: '', signatureEnabled: false, headerName: 'x-webhook-signature', retentionDays: 30, rules: [] });
  }, [open, initial]);
  const change = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  function submit(event) {
    event.preventDefault(); setError('');
    if (!form.name.trim()) return setError('Give this endpoint a name.');
    if (form.destinationUrl.trim()) {
      try { const url = new URL(form.destinationUrl.trim()); if (!['http:', 'https:'].includes(url.protocol)) throw new Error(); }
      catch { return setError('Destination must be a valid HTTP or HTTPS URL.'); }
    }
    const rules = [];
    for (const item of form.rules) {
      if (!item.field.trim()) continue;
      const rule = { field: item.field.trim(), type: item.type, required: item.required };
      const enumValues = parseEnum(item.enumText);
      if (enumValues) rule.enum = enumValues;
      rules.push(rule);
    }
    onSave({ name: form.name.trim(), description: form.description.trim(), destinationUrl: form.destinationUrl.trim() || null,
      signatureConfig: { enabled: form.signatureEnabled, headerName: form.headerName.trim().toLowerCase() || 'x-webhook-signature' },
      retentionDays: Math.max(1, Math.min(90, Number(form.retentionDays) || 30)), validationRules: rules });
  }
  return <Modal open={open} onClose={onClose} title={initial ? 'Endpoint configuration' : 'Create endpoint'} description={initial ? 'Changes apply to new requests as soon as they are saved.' : 'Create a receiver URL and configure how incoming payloads are checked.'} width="wide" footer={<><Button onClick={onClose} disabled={busy}>Cancel</Button><Button kind="primary" onClick={() => document.getElementById('endpoint-form').requestSubmit()} disabled={busy}>{busy ? 'Saving…' : initial ? 'Save changes' : 'Create endpoint'}</Button></>}>
    <form id="endpoint-form" className="form-stack" onSubmit={submit}>
      <ErrorBlock error={error} />
      <div className="form-grid"><Field label="Endpoint name"><input autoFocus maxLength={100} value={form.name} onChange={(e) => change('name', e.target.value)} placeholder="Payments · staging" /></Field><Field label="Event retention" hint="Events expire automatically after this many days."><select value={form.retentionDays} onChange={(e) => change('retentionDays', e.target.value)}>{[7, 14, 30, 60, 90].map((n) => <option key={n} value={n}>{n} days</option>)}</select></Field></div>
      <Field label="Description"><input maxLength={500} value={form.description} onChange={(e) => change('description', e.target.value)} placeholder="What sends events to this receiver?" /></Field>
      <Field label="Default replay destination" hint="Replay uses this URL unless you override it for an individual event."><input type="url" value={form.destinationUrl} onChange={(e) => change('destinationUrl', e.target.value)} placeholder="https://your-staging-app.dev/webhooks" /></Field>
      <section className="form-section"><div className="form-section-head"><div><h3>Signature verification</h3><p>Verify the raw request body with HMAC-SHA256.</p></div><label className="switch"><input type="checkbox" checked={form.signatureEnabled} onChange={(e) => change('signatureEnabled', e.target.checked)} /><span /></label></div>{form.signatureEnabled && <Field label="Signature header"><input value={form.headerName} onChange={(e) => change('headerName', e.target.value)} placeholder="x-webhook-signature" /></Field>}</section>
      <section className="form-section"><div className="form-section-head"><div><h3>Payload rules</h3><p>Check JSON fields by dot path before accepting the request.</p></div><Button type="button" size="small" onClick={() => change('rules', [...form.rules, freshRule()])}><Plus size={14} />Add rule</Button></div>{form.rules.length === 0 ? <div className="inline-empty">No validation rules configured.</div> : <div className="rule-list">{form.rules.map((rule, index) => <div className="rule-row" key={index}><input aria-label="Field path" placeholder="data.customer.id" value={rule.field} onChange={(e) => change('rules', form.rules.map((r, i) => i === index ? { ...r, field: e.target.value } : r))} /><select aria-label="Expected type" value={rule.type} onChange={(e) => change('rules', form.rules.map((r, i) => i === index ? { ...r, type: e.target.value } : r))}>{['string', 'number', 'boolean', 'object', 'array'].map((t) => <option key={t}>{t}</option>)}</select><input aria-label="Allowed values" placeholder='["paid", 1, true] or paid, pending' value={rule.enumText} onChange={(e) => change('rules', form.rules.map((r, i) => i === index ? { ...r, enumText: e.target.value } : r))} /><label className="check-label"><input type="checkbox" checked={rule.required} onChange={(e) => change('rules', form.rules.map((r, i) => i === index ? { ...r, required: e.target.checked } : r))} />Required</label><button type="button" className="icon-button danger-text" onClick={() => change('rules', form.rules.filter((_, i) => i !== index))} aria-label="Remove rule"><Trash2 size={15} /></button></div>)}</div>}</section>
    </form>
  </Modal>;
}
