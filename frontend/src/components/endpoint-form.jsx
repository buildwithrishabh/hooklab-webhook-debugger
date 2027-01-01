import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, ErrorBlock, Field, IconButton, Modal, Select } from './ui.jsx';

const freshRule = () => ({ id: crypto.randomUUID(), field: '', type: 'string', required: true, enumText: '' });

function parseEnum(text) {
  const source = text.trim();
  if (!source) return undefined;
  try {
    const values = JSON.parse(source);
    if (Array.isArray(values)) return values;
  } catch {
    /* Plain comma-separated text is accepted as a string enum list. */
  }
  const items = source
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  return items.length ? items : undefined;
}

export function EndpointForm({ open, initial, busy, onClose, onSave }) {
  const [form, setForm] = useState({
    name: '',
    description: '',
    destinationUrl: '',
    signatureEnabled: false,
    headerName: 'x-webhook-signature',
    retentionDays: 30,
    rules: [],
  });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setForm(
      initial
        ? {
            name: initial.name || '',
            description: initial.description || '',
            destinationUrl: initial.destinationUrl || '',
            signatureEnabled: Boolean(initial.signatureConfig?.enabled),
            headerName: initial.signatureConfig?.headerName || 'x-webhook-signature',
            retentionDays: initial.retentionDays ?? 30,
            rules: (initial.validationRules || []).map((r) => ({
              id: crypto.randomUUID(),
              field: r.field,
              type: r.type,
              required: r.required !== false,
              enumText: r.enum ? JSON.stringify(r.enum) : '',
            })),
          }
        : {
            name: '',
            description: '',
            destinationUrl: '',
            signatureEnabled: false,
            headerName: 'x-webhook-signature',
            retentionDays: 30,
            rules: [],
          }
    );
  }, [open, initial]);

  const change = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  function updateRule(index, patch) {
    change(
      'rules',
      form.rules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule))
    );
  }

  function submit(event) {
    event.preventDefault();
    setError('');

    if (!form.name.trim()) {
      return setError('Give this endpoint a name.');
    }

    if (form.destinationUrl.trim()) {
      try {
        const url = new URL(form.destinationUrl.trim());
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
      } catch {
        return setError('Destination must be a valid HTTP or HTTPS URL.');
      }
    }

    const rules = [];
    for (const item of form.rules) {
      if (!item.field.trim()) continue;
      const rule = {
        field: item.field.trim(),
        type: item.type,
        required: item.required,
      };
      const enumValues = parseEnum(item.enumText);
      if (enumValues) rule.enum = enumValues;
      rules.push(rule);
    }

    onSave({
      name: form.name.trim(),
      description: form.description.trim(),
      destinationUrl: form.destinationUrl.trim() || null,
      signatureConfig: {
        enabled: form.signatureEnabled,
        headerName: form.headerName.trim().toLowerCase() || 'x-webhook-signature',
      },
      retentionDays: Math.max(1, Math.min(90, Number(form.retentionDays) || 30)),
      validationRules: rules,
    });
  }

  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title={initial ? 'Endpoint configuration' : 'Create endpoint'}
      description={
        initial
          ? 'Changes apply to incoming requests immediately after saving.'
          : 'Create a receiver URL and configure signature and payload checks.'
      }
      width="wide"
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            kind="primary"
            type="submit"
            form="endpoint-form"
            loading={busy}
          >
            {initial ? 'Save changes' : 'Create endpoint'}
          </Button>
        </>
      }
    >
      <form id="endpoint-form" className="form-stack" onSubmit={submit}>
        <ErrorBlock error={error} />

        <div className="form-grid">
          <Field label="Endpoint name">
            <input
              autoFocus
              maxLength={100}
              value={form.name}
              onChange={(e) => change('name', e.target.value)}
              placeholder="Payments · staging"
            />
          </Field>
          <Field label="Event retention" hint="Expired events are purged automatically.">
            <Select
              className="form-field-select"
              ariaLabel="Event retention"
              value={String(form.retentionDays)}
              onChange={(val) => change('retentionDays', Number(val))}
              options={[7, 14, 30, 60, 90].map((n) => ({
                value: String(n),
                label: `${n} days`,
              }))}
            />
          </Field>
        </div>

        <Field label="Description">
          <input
            maxLength={500}
            value={form.description}
            onChange={(e) => change('description', e.target.value)}
            placeholder="What sends events to this receiver?"
          />
        </Field>

        <Field
          label="Default replay destination"
          hint="Used when replaying events unless overridden for a single attempt."
        >
          <input
            type="url"
            value={form.destinationUrl}
            onChange={(e) => change('destinationUrl', e.target.value)}
            placeholder="https://your-staging-app.dev/webhooks"
          />
        </Field>

        <section className="form-section">
          <div className="form-section-head">
            <div>
              <h3>Signature verification</h3>
              <p>Verify the exact raw request body using HMAC-SHA256.</p>
            </div>
            <label className="switch" aria-label="Toggle signature verification">
              <input
                type="checkbox"
                checked={form.signatureEnabled}
                onChange={(e) => change('signatureEnabled', e.target.checked)}
              />
              <span />
            </label>
          </div>
          {form.signatureEnabled && (
            <Field label="Signature header name">
              <input
                value={form.headerName}
                onChange={(e) => change('headerName', e.target.value)}
                placeholder="x-webhook-signature"
              />
            </Field>
          )}
        </section>

        <section className="form-section">
          <div className="form-section-head">
            <div>
              <h3>Payload validation rules</h3>
              <p>Assert JSON fields by dot-path without dropping invalid events.</p>
            </div>
            <Button
              size="small"
              onClick={() => change('rules', [...form.rules, freshRule()])}
            >
              <Plus size={14} />
              Add rule
            </Button>
          </div>

          {form.rules.length === 0 ? (
            <div className="inline-empty">No validation rules configured.</div>
          ) : (
            <div className="rule-list">
              {form.rules.map((rule, index) => (
                <div className="rule-row" key={rule.id}>
                  <input
                    aria-label="Field path"
                    placeholder="data.customer.id"
                    value={rule.field}
                    onChange={(e) => updateRule(index, { field: e.target.value })}
                  />
                  <Select
                    size="compact"
                    ariaLabel="Expected type"
                    value={rule.type}
                    onChange={(val) => updateRule(index, { type: val })}
                    options={['string', 'number', 'boolean', 'object', 'array']}
                  />
                  <input
                    aria-label="Allowed values"
                    placeholder='paid, pending or ["paid", 1]'
                    value={rule.enumText}
                    onChange={(e) => updateRule(index, { enumText: e.target.value })}
                  />
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={rule.required}
                      onChange={(e) => updateRule(index, { required: e.target.checked })}
                    />
                    Required
                  </label>
                  <IconButton
                    label="Remove rule"
                    className="danger-text"
                    onClick={() =>
                      change(
                        'rules',
                        form.rules.filter((_, i) => i !== index)
                      )
                    }
                  >
                    <Trash2 size={15} />
                  </IconButton>
                </div>
              ))}
            </div>
          )}
        </section>
      </form>
    </Modal>
  );
}
