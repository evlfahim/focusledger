import { describe, it, expect } from 'vitest';
import { validateEvent, validateTask, validateNote, validateAction, validateProof } from './validate.js';

describe('data model validation', () => {
  it('accepts a valid event', () => {
    const r = validateEvent({ id: 'e1', title: 'Standup', start: '2026-12-05T09:00:00Z' });
    expect(r.ok).toBe(true);
  });
  it('rejects event missing title', () => {
    const r = validateEvent({ id: 'e1', start: '2026-12-05T09:00:00Z' });
    expect(r.ok).toBe(false);
  });
  it('rejects event with bad extra prop', () => {
    const r = validateEvent({ id: 'e1', title: 'x', start: 's', bogus: 1 });
    expect(r.ok).toBe(false);
  });
  it('accepts valid task and rejects bad priority', () => {
    expect(validateTask({ id: 't1', title: 'x', done: false, priority: 'high' }).ok).toBe(true);
    expect(validateTask({ id: 't1', title: 'x', done: false, priority: 'nope' }).ok).toBe(false);
  });
  it('accepts valid note', () => {
    expect(validateNote({ id: 'n1', path: 'a.md', title: 'A', body: 'b' }).ok).toBe(true);
  });
  it('accepts valid action and rejects bad kind', () => {
    expect(validateAction({ id: 'a1', kind: 'task', title: 'x', sourceId: 't1', done: false }).ok).toBe(true);
    expect(validateAction({ id: 'a1', kind: 'weird', title: 'x', sourceId: 't1', done: false }).ok).toBe(false);
  });
  it('accepts valid proof and rejects empty text', () => {
    expect(validateProof({ id: 'p1', actionId: 'a1', text: 'done', kind: 'sentence', createdAt: '2026-12-05T00:00:00Z' }).ok).toBe(true);
    expect(validateProof({ id: 'p1', actionId: 'a1', text: '', kind: 'sentence', createdAt: 'x' }).ok).toBe(false);
  });
});
