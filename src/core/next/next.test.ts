import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createStorage } from '../storage/storage.js';
import { scoreAction, rankActions, pickNextAction, nextAction } from './next.js';
import type { TimelineItem } from '../planner/planner.js';
import type { Task, Event } from '../model/types.js';

let dir: string;
beforeEach(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fl-next-')); });
afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }); });

const today = '2026-12-05';

function item(partial: Partial<TimelineItem>): TimelineItem {
  return { kind: 'task', id: 'x', title: 'X', done: false, sourceId: 'x', ...partial };
}

describe('scoreAction', () => {
  it('ranks overdue high-priority tasks above future low-priority tasks', () => {
    const a = scoreAction(item({ kind: 'task', title: 'A', due: '2026-12-01', priority: 'urgent' }), today);
    const b = scoreAction(item({ kind: 'task', title: 'B', due: '2026-12-10', priority: 'low' }), today);
    expect(a.score).toBeGreaterThan(b.score);
    expect(a.reasons.join(' ')).toMatch(/overdue/);
  });

  it('gives bonus for linked notes', () => {
    const withNotes = scoreAction(item({ kind: 'task', due: '2026-12-05', notePaths: ['a.md', 'b.md'] }), today);
    const without = scoreAction(item({ kind: 'task', due: '2026-12-05' }), today);
    expect(withNotes.score).toBeGreaterThan(without.score);
  });

  it('scores notes as context only', () => {
    const n = scoreAction(item({ kind: 'note', title: 'Note' }), today);
    expect(n.score).toBeLessThan(10);
  });
});

describe('rankActions / pickNextAction', () => {
  it('picks the highest-scoring action and excludes done/notes', () => {
    const items: TimelineItem[] = [
      item({ kind: 'task', id: 't1', title: 'Done', done: true, due: '2026-12-01', priority: 'urgent' }),
      item({ kind: 'task', id: 't2', title: 'Overdue urgent', due: '2026-12-01', priority: 'urgent' }),
      item({ kind: 'event', id: 'e1', title: 'Event', start: '2026-12-05T09:00:00' }),
      item({ kind: 'note', id: 'n1', title: 'Note' }),
    ];
    const ranking = rankActions(items, today);
    expect(ranking[0]!.item.id).toBe('t2');
    expect(ranking.map((r) => r.item.kind)).not.toContain('note');
    const plan = { date: today, items };
    const result = pickNextAction(plan, today);
    expect(result.winner?.item.id).toBe('t2');
  });

  it('returns null winner for empty plan', () => {
    const result = pickNextAction({ date: today, items: [] }, today);
    expect(result.winner).toBeNull();
    expect(result.ranking).toEqual([]);
  });
});

describe('nextAction (storage)', () => {
  it('reads storage and returns a winner', async () => {
    const storage = createStorage(dir);
    const tasks: Task[] = [
      { id: 't1', title: 'Overdue', done: false, due: '2026-12-01', priority: 'high' },
      { id: 't2', title: 'Today', done: false, due: '2026-12-05', priority: 'low' },
    ];
    const events: Event[] = [{ id: 'e1', title: 'Standup', start: '2026-12-05T09:00:00' }];
    await storage.writeCollection('tasks', tasks);
    await storage.writeCollection('events', events);
    const result = await nextAction(storage, { date: today });
    expect(result.winner?.item.title).toBe('Overdue');
  });
});

describe('next-action edge cases', () => {
  it('ranks events over notes and excludes done items from ranking', () => {
    const items: TimelineItem[] = [
      item({ kind: 'event', id: 'e1', title: 'Event', start: '2026-12-05T09:00:00' }),
      item({ kind: 'note', id: 'n1', title: 'Note' }),
      item({ kind: 'task', id: 't1', title: 'Done', done: true, due: '2026-12-01', priority: 'urgent' }),
    ];
    const ranking = rankActions(items, today);
    expect(ranking.every((r) => !r.item.done)).toBe(true);
    expect(ranking.every((r) => r.item.kind !== 'note')).toBe(true);
    expect(ranking[0]!.item.kind).toBe('event');
  });

  it('caps overdue bonus at 80 points', () => {
    const r = scoreAction(item({ kind: 'task', due: '2026-11-01', priority: 'low' }), today);
    // low 10 + capped overdue 80 + task 5 = 95
    expect(r.score).toBe(95);
  });
});
