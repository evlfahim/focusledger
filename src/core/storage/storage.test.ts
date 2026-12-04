import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createStorage } from './storage.js';

let dir: string;
beforeEach(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fl-storage-')); });
afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }); });

describe('storage', () => {
  it('writes and reads JSON collections', async () => {
    const s = createStorage(dir);
    await s.writeCollection('tasks', [{ id: 't1', title: 'x', done: false }]);
    expect(await s.readCollection('tasks')).toEqual([{ id: 't1', title: 'x', done: false }]);
    expect(await s.readJson('missing')).toBeNull();
    expect(await s.readCollection('missing')).toEqual([]);
  });

  it('writes and reads notes with frontmatter', async () => {
    const s = createStorage(dir);
    await s.writeNote({ id: 'a', path: 'a.md', title: 'Alpha', body: 'hello [[Beta]]', tags: ['x'] });
    const note = await s.readNote('a.md');
    expect(note?.title).toBe('Alpha');
    expect(note?.tags).toEqual(['x']);
    expect(note?.links).toContain('Beta');
    const all = await s.listNotes();
    expect(all.map((n) => n.path)).toEqual(['a.md']);
  });

  it('lists nested notes and deletes', async () => {
    const s = createStorage(dir);
    await s.writeNote({ id: 'b', path: 'sub/b.md', title: 'Beta', body: 'b' });
    await s.writeNote({ id: 'a', path: 'a.md', title: 'Alpha', body: 'a' });
    expect((await s.listNotes()).map((n) => n.path)).toEqual(['a.md', 'sub/b.md']);
    await s.deleteNote('a.md');
    expect((await s.listNotes()).map((n) => n.path)).toEqual(['sub/b.md']);
  });

  it('rejects note paths escaping the notes dir', async () => {
    const s = createStorage(dir);
    await expect(s.readNote('../outside.md')).rejects.toThrow();
  });
});
