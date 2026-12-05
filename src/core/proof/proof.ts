import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Storage } from '../storage/storage.js';
import type { Event, Note, Proof, Task } from '../model/types.js';
import { validateProof, formatErrors } from '../model/validate.js';

export type ProofKind = 'file' | 'link' | 'sentence';

/** Classify a proof text: link > file > sentence. */
export function classifyProof(text: string): ProofKind {
  const t = text.trim();
  if (/^(https?:|mailto:|obsidian:)/i.test(t)) return 'link';
  if (/^[\w./\\-]+\.[\w]{1,10}$/.test(t) || /^[\w./\\-]+\/[\w./\\-]+$/.test(t)) return 'file';
  return 'sentence';
}

function proofsDir(storage: Storage): string {
  return path.join(storage.root, 'proofs');
}

/** List all proofs stored under .focusledger/proofs/. */
export async function listProofs(storage: Storage): Promise<Proof[]> {
  const dir = proofsDir(storage);
  let entries: string[] = [];
  try {
    entries = await fs.readdir(dir);
  } catch (err: any) {
    if (err?.code === 'ENOENT') return [];
    throw err;
  }
  const out: Proof[] = [];
  for (const f of entries) {
    if (!f.endsWith('.json')) continue;
    try {
      const raw = await fs.readFile(path.join(dir, f), 'utf8');
      const parsed = JSON.parse(raw) as Proof;
      const v = validateProof(parsed);
      if (v.ok) out.push(v.value);
    } catch { /* skip unreadable */ }
  }
  out.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return out;
}

/** Get the proof for a given action id (latest wins). */
export async function getProof(storage: Storage, actionId: string): Promise<Proof | null> {
  const proofs = await listProofs(storage);
  const matches = proofs.filter((p) => p.actionId === actionId);
  return matches[matches.length - 1] ?? null;
}

export interface CloseActionOptions {
  now?: string; // ISO 8601, defaults to now
  markTaskDone?: boolean; // default true
}

/**
 * Close an action by recording a proof entry as a local file.
 * If the action id maps to a task, the task is marked done.
 */
export async function closeAction(
  storage: Storage,
  actionId: string,
  text: string,
  opts: CloseActionOptions = {},
): Promise<Proof> {
  const trimmed = (text ?? '').trim();
  if (!trimmed) throw new Error('Proof text is required');

  // Validate the action id against events/tasks/notes before recording.
  const prefix = actionId.startsWith('event-') ? 'event-' : actionId.startsWith('task-') ? 'task-' : actionId.startsWith('note-') ? 'note-' : null;
  const sourceId = prefix ? actionId.slice(prefix.length) : actionId;
  const [events, tasks, notes] = await Promise.all([
    storage.readCollection<Event>('events'),
    storage.readCollection<Task>('tasks'),
    storage.listNotes(),
  ]);
  const event = events.find((e) => e.id === sourceId);
  const task = tasks.find((t) => t.id === sourceId);
  const note = notes.find((n) => n.id === sourceId || n.path === sourceId);
  if (!event && !task && !note) {
    throw new Error(`Unknown action id: ${actionId}`);
  }

  const proof: Proof = {
    id: randomUUID(),
    actionId,
    text: trimmed,
    kind: classifyProof(trimmed),
    createdAt: opts.now ?? new Date().toISOString(),
  };
  const v = validateProof(proof);
  if (!v.ok) throw new Error(`Invalid proof: ${formatErrors(v.errors)}`);

  const dir = proofsDir(storage);
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, `${proof.id}.json`);
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(proof, null, 2) + '\n', 'utf8');
  await fs.rename(tmp, file);

  if (opts.markTaskDone !== false) {
    if (task && !task.done) {
      task.done = true;
      await storage.writeCollection('tasks', tasks);
    }
    if (event && !event.done) {
      event.done = true;
      await storage.writeCollection('events', events);
    }
    if (note && !note.done) {
      await storage.writeNote({ ...note, done: true });
    }
  }

  return proof;
}

/** Remove a proof file (used by tests / undo). */
export async function deleteProof(storage: Storage, proofId: string): Promise<void> {
  const file = path.join(proofsDir(storage), `${proofId}.json`);
  try {
    await fs.unlink(file);
  } catch (err: any) {
    if (err?.code !== 'ENOENT') throw err;
  }
}
