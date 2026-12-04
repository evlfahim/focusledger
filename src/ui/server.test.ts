import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createServer } from './server.js';

let dir: string;
let server: ReturnType<typeof createServer>;
let base: string;

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fl-ui-'));
  await fs.mkdir(path.join(dir, '.focusledger'), { recursive: true });
  server = createServer({ dir });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as AddressInfo).port;
  base = `http://127.0.0.1:${port}`;
});

afterEach(async () => {
  await new Promise((r) => server.close(r));
  await fs.rm(dir, { recursive: true, force: true });
});

async function seedTask(task: object) {
  await fs.writeFile(path.join(dir, '.focusledger', 'tasks.json'), JSON.stringify([task]));
}

describe('web UI server', () => {
  it('serves the Today page as HTML', async () => {
    await seedTask({ id: 't1', title: 'Write report', due: new Date().toISOString().slice(0, 10), priority: 'high', done: false });
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('Write report');
    expect(html).toContain('Next action');
  });

  it('serves /api/today and /api/next as JSON', async () => {
    await seedTask({ id: 't1', title: 'Write report', due: new Date().toISOString().slice(0, 10), priority: 'high', done: false });
    const today = await (await fetch(`${base}/api/today`)).json();
    expect(today.items).toHaveLength(1);
    expect(today.next.title).toBe('Write report');
    const next = await (await fetch(`${base}/api/next`)).json();
    expect(next.winner.title).toBe('Write report');
  });

  it('POST /api/done stores a proof and marks task done', async () => {
    await seedTask({ id: 't1', title: 'X', done: false });
    const res = await fetch(`${base}/api/done`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 't1', proof: 'https://example.com/x' }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.proof.kind).toBe('link');
    const tasks = JSON.parse(await fs.readFile(path.join(dir, '.focusledger', 'tasks.json'), 'utf8'));
    expect(tasks[0].done).toBe(true);
    const proofs = await (await fetch(`${base}/api/proofs`)).json();
    expect(proofs).toHaveLength(1);
  });

  it('rejects bad /api/done bodies', async () => {
    const res = await fetch(`${base}/api/done`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    expect(res.status).toBe(400);
  });

  it('404s unknown paths', async () => {
    const res = await fetch(`${base}/nope`);
    expect(res.status).toBe(404);
  });
});
