import { describe, expect, it } from 'vitest';
import { validateWebhookPayload } from '../../src/lib/payloadValidator.js';

describe('validateWebhookPayload', () => {
  it('returns not_configured when no rules are provided', () => {
    const result = validateWebhookPayload({
      parsedBody: { ok: true },
      isJson: true,
      validationRules: [],
    });
    expect(result).toEqual({ status: 'not_configured', errors: [] });
  });

  it('returns skipped_non_json when payload is not JSON', () => {
    const result = validateWebhookPayload({
      parsedBody: null,
      isJson: false,
      validationRules: [{ field: 'type', type: 'string', required: true }],
    });
    expect(result).toEqual({ status: 'skipped_non_json', errors: [] });
  });

  it('validates nested dot-notation fields, types, and enums', () => {
    const rules = [
      { field: 'event', type: 'string', required: true, enum: ['paid', 'failed'] },
      { field: 'data.amount', type: 'number', required: true },
      { field: 'data.tags', type: 'array', required: false },
      { field: 'data.meta', type: 'object', required: true },
    ];

    const valid = validateWebhookPayload({
      parsedBody: {
        event: 'paid',
        data: { amount: 500, tags: ['vip'], meta: { currency: 'USD' } },
      },
      isJson: true,
      validationRules: rules,
    });
    expect(valid).toEqual({ status: 'valid', errors: [] });

    const invalid = validateWebhookPayload({
      parsedBody: {
        event: 'unknown',
        data: { amount: '500', tags: 'not-array' },
      },
      isJson: true,
      validationRules: rules,
    });
    expect(invalid.status).toBe('invalid');
    expect(invalid.errors.map((e) => `${e.field}:${e.rule}`)).toEqual([
      'event:enum',
      'data.amount:type',
      'data.tags:type',
      'data.meta:required',
    ]);
  });
});
