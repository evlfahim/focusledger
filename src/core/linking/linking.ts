import type { Storage } from '../storage/storage.js';
import type { Event, Note, Task } from '../model/types.js';

/** Normalize a note reference (wikilink or path) to a relative .md path. */
export function normalizeNoteRef(ref: string): string {
  let r = ref.trim();
  // strip wikilink alias/heading: [[path#heading|alias]]
  r = r.replace(/^\[\[/, '').replace(/\]\]$/, '');
  r = r.split('|')[0]!.split('#')[0]!.trim();
  r = r.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\//, '');
  if (!r) return '';
  if (!r.endsWith('.md')) r += '.md';
  return r;
}

/** Extract [[wikilink]] references from free text. */
export function extractWikilinks(text: string): string[] {
  return [...text.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]+)?\]\]/g)]
    .map((m) => (m[1] ?? '').trim())
    .filter(Boolean);
}

export interface ResolvedRefs {
  notes: Note[];
  missing: string[];
}

/**
 * Resolve a list of note references against the storage notes directory.
 * Matches by exact path, path without extension, note id, or title.
 */
export async function resolveNoteRefs(storage: Storage, refs: string[]): Promise<ResolvedRefs> {
  const notes = await storage.listNotes();
  const byPath = new Map<string, Note>();
  const byId = new Map<string, Note>();
  const byTitle = new Map<string, Note>();
  for (const n of notes) {
    byPath.set(n.path, n);
    byPath.set(n.path.replace(/\.md$/, ''), n);
    byId.set(n.id, n);
    byTitle.set(n.title.toLowerCase(), n);
  }
  const out: Note[] = [];
  const missing: string[] = [];
  const seen = new Set<string>();
  for (const raw of refs) {
    const norm = normalizeNoteRef(raw);
    if (!norm) continue;
    const key = norm.replace(/\.md$/, '');
    let found = byPath.get(norm) ?? byPath.get(key) ?? byId.get(key) ?? byTitle.get(raw.trim().toLowerCase());
    if (!found) {
      // try matching by title of the ref itself
      found = byTitle.get(norm.replace(/\.md$/, '').toLowerCase());
    }
    if (found) {
      if (!seen.has(found.path)) { seen.add(found.path); out.push(found); }
    } else {
      missing.push(raw);
    }
  }
  return { notes: out, missing };
}

/** Attach resolved notes to a task (mutates a copy). */
export async function linkTask(storage: Storage, task: Task): Promise<{ task: Task; notes: Note[]; missing: string[] }> {
  const refs = task.notePaths ?? [];
  const { notes, missing } = await resolveNoteRefs(storage, refs);
  return { task: { ...task, notePaths: notes.map((n) => n.path) }, notes, missing };
}

/** Attach resolved notes to an event; also extracts [[wikilinks]] from notes/description. */
export async function linkEvent(storage: Storage, event: Event): Promise<{ event: Event; notes: Note[]; missing: string[] }> {
  const refs = [...(event.notePaths ?? [])];
  if (event.notes) refs.push(...extractWikilinks(event.notes));
  const { notes, missing } = await resolveNoteRefs(storage, refs);
  return { event: { ...event, notePaths: notes.map((n) => n.path) }, notes, missing };
}

/** Resolve a note's own [[wikilinks]] to existing notes. */
export async function linkNote(storage: Storage, note: Note): Promise<{ note: Note; notes: Note[]; missing: string[] }> {
  const refs = note.links ?? extractWikilinks(note.body);
  const { notes, missing } = await resolveNoteRefs(storage, refs);
  return { note: { ...note, links: notes.map((n) => n.path) }, notes, missing };
}
