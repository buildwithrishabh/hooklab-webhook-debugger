import { describe, expect, it } from 'vitest';
import { compareEvents } from '../../src/lib/eventDiff.js';

describe('compareEvents', () => {
  it('diffs headers and nested JSON objects/arrays deterministically', () => {
    const left = {
      id: 'ev1',
      headers: { 'Content-Type': 'application/json', 'X-Old': '1', 'X-Trace': 'a' },
      rawBody: '{"a":1}',
      parsedBody: {
        event: 'payment.pending',
        amount: 100,
        items: ['x', 'y'],
        meta: { region: 'us', removed: true },
      },
    };
    const right = {
      id: 'ev2',
      headers: { 'content-type': 'application/json', 'X-New': '2', 'X-Trace': 'b' },
      rawBody: '{"a":2}',
      parsedBody: {
        event: 'payment.succeeded',
        amount: 100,
        items: ['x', 'z', 'extra'],
        meta: { region: 'us', added: 'yes' },
      },
    };

    const diff = compareEvents(left, right);

    expect(diff.leftId).toBe('ev1');
    expect(diff.rightId).toBe('ev2');
    expect(diff.headers).toEqual({
      added: { 'x-new': '2' },
      removed: { 'x-old': '1' },
      changed: { 'x-trace': { left: 'a', right: 'b' } },
    });
    expect(diff.body.isJsonCompared).toBe(true);
    expect(diff.body.rawBodyChanged).toBe(true);
    expect(diff.body.added).toEqual({ 'items[2]': 'extra', 'meta.added': 'yes' });
    expect(diff.body.removed).toEqual({ 'meta.removed': true });
    expect(diff.body.changed).toEqual({
      event: { left: 'payment.pending', right: 'payment.succeeded' },
      'items[1]': { left: 'y', right: 'z' },
    });
  });

  it('sets isJsonCompared to false when either payload is non-JSON', () => {
    const diff = compareEvents(
      { id: '1', headers: {}, rawBody: 'hello', parsedBody: null },
      { id: '2', headers: {}, rawBody: 'world', parsedBody: { a: 1 } }
    );
    expect(diff.body.isJsonCompared).toBe(false);
    expect(diff.body.rawBodyChanged).toBe(true);
    expect(diff.body.added).toEqual({});
    expect(diff.body.removed).toEqual({});
    expect(diff.body.changed).toEqual({});
  });
});
