import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createStorage } from '../storage/storage.js';
import type { Task } from '../model/types.js';
import { classifyProof, closeAction, listProofs, getProof, deleteProof } from './proof.js';

let dir: string;
beforeEach(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fl-proof-')); });
afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }); });

describe('classifyProof', () => {
  it('classifies links, files and sentences', () => {
    expect(classifyProof('https://example.com/x')).toBe('link');
    expect(classifyProof('mailto:a@b.c')).toBe('link');
    expect(classifyProof('notes/report.md')).toBe('file');
    expect(classifyProof('report.pdf')).toBe('file');
    expect(classifyProof('shipped the thing')).toBe('sentence');
  });
});

describe('closeAction', () => {
  it('stores a proof file and marks the task done', async () => {
    const storage = createStorage(dir);
    await storage.writeCollection('tasks', [{ id: 't1', title: 'Do it', done: false, due: '2026-12-05' }]);
    const proof = await closeAction(storage, 'task-t1', 'https://example.com/done', { now: '2026-12-05T10:00:00.000Z' });
    expect(proof.actionId).toBe('task-t1');
    expect(proof.kind).toBe('link');
    expect(proof.createdAt).toBe('2026-12-05T10:00:00.000Z');
    const proofs = await listProofs(storage);
    expect(proofs).toHaveLength(1);
    const tasks = await storage.readCollection<Task>('tasks');
    expect(tasks[0]!.done).toBe(true);
    const got = await getProof(storage, 'task-t1');
    expect(got?.id).toBe(proof.id);
  });

  it('rejects empty proof text', async () => {
    const storage = createStorage(dir);
    await expect(closeAction(storage, 'task-x', '   ')).rejects.toThrow('Proof text');
  });

  it('does not mark unrelated tasks done', async () => {
    const storage = createStorage(dir);
    await storage.writeCollection('tasks', [
      { id: 't1', title: 'A', done: false },
      { id: 't2', title: 'B', done: false },
    ]);
    await closeAction(storage, 'task-t1', 'did it');
    const tasks = await storage.readCollection<Task>('tasks');
    expect(tasks.find((t) => t.id === 't1')!.done).toBe(true);
    expect(tasks.find((t) => t.id === 't2')!.done).toBe(false);
  });

  it('deleteProof removes the file', async () => {
    const storage = createStorage(dir);
    await storage.writeCollection('tasks', [{ id: 't1', title: 'X', done: false }]);
    const proof = await closeAction(storage, 'task-t1', 'done');
    await deleteProof(storage, proof.id);
    expect(await listProofs(storage)).toHaveLength(0);
  });
});

describe('proof edge cases', () => {
  it('overwrites an existing proof for the same action', async () => {
    const storage = createStorage(dir);
    await storage.writeCollection('tasks', [{ id: 't1', title: 'X', done: false }]);
    await closeAction(storage, 'task-t1', 'first');
    await closeAction(storage, 'task-t1', 'second');
    const proofs = await listProofs(storage);
    expect(proofs.filter((p) => p.actionId === 'task-t1').length).toBeGreaterThanOrEqual(1);
    expect((await getProof(storage, 'task-t1'))?.text).toBe('second');
  });

  it('classifies file paths with directories', () => {
    expect(classifyProof('a/b/c.md')).toBe('file');
  });
});

describe('closeAction validation', () => {
  it('rejects unknown ids', async () => {
    const storage = createStorage(dir);
    await expect(closeAction(storage, 'task-nope', 'done')).rejects.toThrow('Unknown action id');
    await expect(closeAction(storage, 'nonexistent', 'done')).rejects.toThrow('Unknown action id');
  });

  it('marks events done', async () => {
    const storage = createStorage(dir);
    await storage.writeCollection('events', [{ id: 'e1', title: 'Standup', start: '2026-12-05T09:00:00Z' }]);
    await closeAction(storage, 'event-e1', 'https://example.com/x');
    const events = await storage.readCollection<any>('events');
    expect(events[0].done).toBe(true);
  });

  it('marks notes done via frontmatter', async () => {
    const storage = createStorage(dir);
    await storage.writeNote({ id: 'n1', path: 'n1.md', title: 'Note', body: 'body' });
    await closeAction(storage, 'note-n1', 'did it');
    const note = await storage.readNote('n1.md');
    expect(note?.done).toBe(true);
  });

  it('accepts bare source ids', async () => {
    const storage = createStorage(dir);
    await storage.writeCollection('tasks', [{ id: 't1', title: 'X', done: false }]);
    await closeAction(storage, 't1', 'done');
    const tasks = await storage.readCollection<any>('tasks');
    expect(tasks[0].done).toBe(true);
  });
});
