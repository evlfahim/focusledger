import { describe, it, expect, beforeEach, afterEach, beforeAll } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';

const run = promisify(execFile);
const execFileAsync = promisify(execFile);
const CLI = path.resolve(__dirname, '..', '..', 'dist', 'cli', 'cli.js');

beforeAll(async () => {
  await execFileAsync('npm', ['run', 'build'], { cwd: path.resolve(__dirname, '..', '..') });
}, 120000);

let dir: string;
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fl-cli-'));
  await fs.mkdir(path.join(dir, '.focusledger'), { recursive: true });
});
afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }); });

async function cli(...args: string[]) {
  return run('node', [CLI, ...args, '--dir', dir]);
}

describe('CLI', () => {
  it('prints usage with no args', async () => {
    await expect(run('node', [CLI])).rejects.toMatchObject({ code: 1 });
  });

  it('today prints markdown and next prints the winner', { timeout: 30000 }, async () => {
    const today = new Date().toISOString().slice(0, 10);
    await fs.writeFile(path.join(dir, '.focusledger', 'tasks.json'),
      JSON.stringify([{ id: 't1', title: 'Write report', due: today, priority: 'high', done: false }]));
    const t = await cli('today');
    expect(t.stdout).toContain('# Today');
    expect(t.stdout).toContain('Write report');
    const n = await cli('next');
    expect(n.stdout).toContain('Write report');
  });

  it('done requires --proof and marks task done', async () => {
    await fs.writeFile(path.join(dir, '.focusledger', 'tasks.json'),
      JSON.stringify([{ id: 't1', title: 'X', done: false }]));
    await expect(cli('done', 't1')).rejects.toMatchObject({ code: 2 });
    const d = await cli('done', 't1', '--proof', 'https://example.com/x');
    expect(d.stdout).toContain('Done: t1');
    const tasks = JSON.parse(await fs.readFile(path.join(dir, '.focusledger', 'tasks.json'), 'utf8'));
    expect(tasks[0].done).toBe(true);
  });
});

describe('CLI done validation', () => {
  it('rejects unknown id with exit 2', async () => {
    await expect(cli('done', 'nope', '--proof', 'x')).rejects.toMatchObject({ code: 2 });
  });
});
