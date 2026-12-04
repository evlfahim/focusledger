import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createStorage } from '../storage/storage.js';
import { buildPlan, buildActionablePlan } from './planner.js';
import type { Event, Task, Note } from '../model/types.js';

let dir: string;
beforeEach(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fl-plan-')); });
afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }); });

const date = '2026-12-05';

describe('buildPlan', () => {
  it('merges events, tasks and linked notes into one sorted timeline', async () => {
    const storage = createStorage(dir);
    const events: Event[] = [
      { id: 'e1', title: 'Standup', start: '2026-12-05T09:00:00', end: '2026-12-05T09:30:00' },
      { id: 'e2', title: 'All-day focus', start: '2026-12-05', allDay: true },
      { id: 'e3', title: 'Tomorrow', start: '2026-12-06T09:00:00' },
    ];
    const tasks: Task[] = [
      { id: 't1', title: 'Write report', done: false, due: '2026-12-05', priority: 'high', notePaths: ['report.md'] },
      { id: 't2', title: 'Overdue', done: false, due: '2026-12-01' },
      { id: 't3', title: 'Future', done: false, due: '2026-12-10' },
      { id: 't4', title: 'Done', done: true, due: '2026-12-05' },
    ];
    const notes: Note[] = [
      { id: 'report', path: 'report.md', title: 'Report', body: 'notes' },
    ];
    const plan = await buildPlan(storage, { date, events, tasks, notes });
    const titles = plan.items.map((i) => `${i.kind}:${i.title}`);
    expect(titles).toContain('event:Standup');
    expect(titles).toContain('event:All-day focus');
    expect(titles).toContain('task:Write report');
    expect(titles).toContain('task:Overdue');
    expect(titles).toContain('note:Report');
    expect(titles).not.toContain('event:Tomorrow');
    expect(titles).not.toContain('task:Future');
    // sorted by time
    const times = plan.items.map((i) => i.start ?? i.due ?? '9999-12-31');
    const sorted = [...times].sort();
    expect(times).toEqual(sorted);
  });

  it('reads from storage when options omit collections', async () => {
    const storage = createStorage(dir);
    await storage.writeCollection('events', [{ id: 'e1', title: 'X', start: '2026-12-05T10:00:00' }]);
    await storage.writeCollection('tasks', [{ id: 't1', title: 'Y', done: false, due: '2026-12-05' }]);
    const plan = await buildPlan(storage, { date });
    expect(plan.items.map((i) => i.kind).sort()).toEqual(['event', 'task']);
  });

  it('buildActionablePlan filters done tasks', async () => {
    const storage = createStorage(dir);
    const tasks: Task[] = [
      { id: 't1', title: 'Open', done: false, due: '2026-12-05' },
      { id: 't2', title: 'Closed', done: true, due: '2026-12-05' },
    ];
    const plan = await buildActionablePlan(storage, { date, tasks, notes: [] });
    expect(plan.items.map((i) => i.title)).toEqual(['Open']);
  });

  it('skips linked notes that do not exist', async () => {
    const storage = createStorage(dir);
    const tasks: Task[] = [{ id: 't1', title: 'X', done: false, due: '2026-12-05', notePaths: ['missing.md'] }];
    const plan = await buildPlan(storage, { date, tasks, notes: [] });
    expect(plan.items.filter((i) => i.kind === 'note')).toHaveLength(0);
  });
});

describe('buildPlan edge cases', () => {
  it('excludes done tasks from actionable plan but keeps them in full plan', async () => {
    const storage = createStorage(dir);
    const tasks: Task[] = [
      { id: 't1', title: 'Done', done: true, due: '2026-12-05' },
      { id: 't2', title: 'Open', done: false, due: '2026-12-05' },
    ];
    const full = await buildPlan(storage, { date, tasks });
    const actionable = await buildActionablePlan(storage, { date, tasks });
    expect(full.items.filter((i) => i.kind === 'task')).toHaveLength(2);
    expect(actionable.items.filter((i) => i.kind === 'task')).toHaveLength(1);
    expect(actionable.items[0]!.title).toBe('Open');
  });

  it('includes multi-day events spanning the date', async () => {
    const storage = createStorage(dir);
    const events: Event[] = [{ id: 'e1', title: 'Span', start: '2026-12-04T09:00:00', end: '2026-12-06T17:00:00' }];
    const plan = await buildPlan(storage, { date, events });
    expect(plan.items.some((i) => i.title === 'Span')).toBe(true);
  });

  it('skips linked notes that do not exist', async () => {
    const storage = createStorage(dir);
    const tasks: Task[] = [{ id: 't1', title: 'T', done: false, due: '2026-12-05', notePaths: ['missing.md'] }];
    const plan = await buildPlan(storage, { date, tasks, notes: [] });
    expect(plan.items.filter((i) => i.kind === 'note')).toHaveLength(0);
  });
});
