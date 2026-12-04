import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { createStorage, type Storage } from '../storage/storage.js';
import { renderMarkdown, renderHtml, renderToday } from './render.js';
import type { Plan } from '../planner/planner.js';
import type { NextActionResult } from '../next/next.js';

let dir: string;
let storage: Storage;
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fl-render-'));
  storage = createStorage(dir);
  await storage.writeCollection('tasks', [
    { id: 't1', title: 'Write report', done: false, due: '2026-12-05', priority: 'high', notePaths: ['n.md'] },
    { id: 't2', title: 'Done thing', done: true, due: '2026-12-05' },
  ]);
  await storage.writeCollection('events', [
    { id: 'e1', title: 'Standup', start: '2026-12-05T09:00:00', end: '2026-12-05T09:30:00' },
  ]);
});
afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }); });

describe('render', () => {
  it('renders markdown with next action and timeline', async () => {
    const { markdown, plan, next } = await renderToday(storage, { date: '2026-12-05' });
    expect(plan.date).toBe('2026-12-05');
    expect(next.winner?.item.title).toBe('Write report');
    expect(markdown).toContain('# Today — 2026-12-05');
    expect(markdown).toContain('Write report');
    expect(markdown).toContain('Standup');
    expect(markdown).toContain('Next action');
  });

  it('renders self-contained HTML with escaped content', async () => {
    const { html } = await renderToday(storage, { date: '2026-12-05' });
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('Write report');
    expect(html).toContain('Next action');
    expect(html).toContain('</html>');
  });

  it('escapes HTML in titles', () => {
    const plan: Plan = { date: '2026-12-05', items: [{ kind: 'task', id: 'task-x', title: '<b>&"x"</b>', done: false, sourceId: 'x' }] };
    const next: NextActionResult = { date: '2026-12-05', winner: null, ranking: [] };
    const html = renderHtml(plan, next, []);
    expect(html).toContain('&lt;b&gt;&amp;&quot;x&quot;&lt;/b&gt;');
    expect(html).not.toContain('<b>&"x"</b>');
  });

  it('shows empty state when nothing scheduled', () => {
    const plan: Plan = { date: '2026-12-05', items: [] };
    const next: NextActionResult = { date: '2026-12-05', winner: null, ranking: [] };
    const md = renderMarkdown(plan, next, []);
    expect(md).toContain('Nothing scheduled');
    const html = renderHtml(plan, next, []);
    expect(html).toContain('Nothing scheduled');
  });

  it('includes ranking when requested', async () => {
    const { markdown } = await renderToday(storage, { date: '2026-12-05', includeRanking: true });
    expect(markdown).toContain('## Ranking');
  });
});
