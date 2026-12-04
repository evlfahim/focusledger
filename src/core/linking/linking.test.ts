import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createStorage } from '../storage/storage.js';
import { normalizeNoteRef, extractWikilinks, resolveNoteRefs, linkTask, linkEvent, linkNote } from './linking.js';

let dir: string;
let storage: ReturnType<typeof createStorage>;

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fl-link-'));
  storage = createStorage(dir);
  await storage.writeNote({ id: 'a', path: 'a.md', title: 'Alpha', body: '# Alpha\n\nSee [[b]] and [[c.md|C]].' });
  await storage.writeNote({ id: 'b', path: 'b.md', title: 'Beta', body: '# Beta' });
});

afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }); });

describe('normalizeNoteRef', () => {
  it('normalizes wikilinks and paths', () => {
    expect(normalizeNoteRef('[[a]]')).toBe('a.md');
    expect(normalizeNoteRef('[[a#sec|alias]]')).toBe('a.md');
    expect(normalizeNoteRef('./b.md')).toBe('b.md');
    expect(normalizeNoteRef('/c')).toBe('c.md');
  });
});

describe('extractWikilinks', () => {
  it('extracts refs', () => {
    expect(extractWikilinks('see [[a]] and [[b|B]]')).toEqual(['a', 'b']);
  });
});

describe('resolveNoteRefs', () => {
  it('resolves by path, id, title; reports missing', async () => {
    const { notes, missing } = await resolveNoteRefs(storage, ['a.md', 'Beta', 'nope']);
    expect(notes.map((n) => n.path).sort()).toEqual(['a.md', 'b.md']);
    expect(missing).toEqual(['nope']);
  });
});

describe('linkTask / linkEvent / linkNote', () => {
  it('links a task', async () => {
    const { task, notes, missing } = await linkTask(storage, { id: 't1', title: 'x', done: false, notePaths: ['a', 'b.md', 'missing'] });
    expect(notes.map((n) => n.path).sort()).toEqual(['a.md', 'b.md']);
    expect(missing).toEqual(['missing']);
    expect(task.notePaths?.sort()).toEqual(['a.md', 'b.md']);
  });

  it('links an event and extracts wikilinks from notes', async () => {
    const { event, notes } = await linkEvent(storage, { id: 'e1', title: 'meet', start: '2026-12-05', notes: 'see [[a]]', notePaths: ['b'] });
    expect(notes.map((n) => n.path).sort()).toEqual(['a.md', 'b.md']);
    expect(event.notePaths?.sort()).toEqual(['a.md', 'b.md']);
  });

  it('links a note via its own wikilinks', async () => {
    const note = (await storage.readNote('a.md'))!;
    const { notes } = await linkNote(storage, note);
    expect(notes.map((n) => n.path)).toEqual(['b.md']);
  });
});
