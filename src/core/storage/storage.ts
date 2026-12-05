import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import type { Note } from '../model/types.js';

export const FOCUSLEDGER_DIR = '.focusledger';

export interface Storage {
  root: string;
  ensure(): Promise<void>;
  readJson<T>(name: string): Promise<T | null>;
  writeJson<T>(name: string, data: T): Promise<void>;
  readCollection<T>(name: string): Promise<T[]>;
  writeCollection<T>(name: string, items: T[]): Promise<void>;
  listNotes(): Promise<Note[]>;
  readNote(relPath: string): Promise<Note | null>;
  writeNote(note: Note): Promise<void>;
  deleteNote(relPath: string): Promise<void>;
}

export function createStorage(rootDir: string): Storage {
  const root = path.join(rootDir, FOCUSLEDGER_DIR);
  const notesDir = path.join(root, 'notes');

  async function ensure(): Promise<void> {
    await fs.mkdir(notesDir, { recursive: true });
  }

  async function readJson<T>(name: string): Promise<T | null> {
    const file = path.join(root, `${name}.json`);
    try {
      const raw = await fs.readFile(file, 'utf8');
      return JSON.parse(raw) as T;
    } catch (err: any) {
      if (err?.code === 'ENOENT') return null;
      throw err;
    }
  }

  async function writeJson<T>(name: string, data: T): Promise<void> {
    await ensure();
    const file = path.join(root, `${name}.json`);
    const tmp = `${file}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
    await fs.rename(tmp, file);
  }

  async function readCollection<T>(name: string): Promise<T[]> {
    const data = await readJson<T[]>(name);
    if (data === null) return [];
    if (!Array.isArray(data)) throw new Error(`Collection ${name} is not an array`);
    return data;
  }

  async function writeCollection<T>(name: string, items: T[]): Promise<void> {
    await writeJson(name, items);
  }

  function notePath(relPath: string): string {
    const resolved = path.resolve(notesDir, relPath);
    if (!resolved.startsWith(notesDir + path.sep) && resolved !== notesDir) {
      throw new Error(`Note path escapes notes directory: ${relPath}`);
    }
    return resolved;
  }

  function parseNoteFile(relPath: string, raw: string): Note {
    let title = '';
    let tags: string[] | undefined;
    let done: boolean | undefined;
    let body = raw;
    const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
    if (fm) {
      body = raw.slice(fm[0].length);
      const lines = (fm[1] ?? '').split(/\r?\n/);
      for (const line of lines) {
        const m = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
        if (!m || m[1] === undefined || m[2] === undefined) continue;
        const key = m[1]!; const value = m[2]!;
        if (key === 'title') title = value.trim().replace(/^["']|["']$/g, '');
        if (key === 'done') {
          const v = value.trim().toLowerCase();
          done = v === 'true' || v === 'yes' || v === '1';
        }
        if (key === 'tags') {
          const v = value.trim();
          tags = v.startsWith('[')
            ? v.replace(/^\[|\]$/g, '').split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean)
            : v.split(/[,\s]+/).filter(Boolean);
        }
      }
    }
    if (!title) {
      const h = body.match(/^#\s+(.+)$/m);
      title = h && h[1] ? h[1].trim() : path.basename(relPath, '.md');
    }
    const links = [...body.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]+)?\]\]/g)].map((m) => (m[1] ?? '').trim()).filter(Boolean);
    const id = relPath.replace(/\.md$/, '');
    return { id, path: relPath, title, body: body.trim(), tags, links: links.length ? links : undefined, done };
  }

  async function listNotes(): Promise<Note[]> {
    await ensure();
    const out: Note[] = [];
    async function walk(dir: string, rel: string): Promise<void> {
      for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
        const relPath = rel ? `${rel}/${entry.name}` : entry.name;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) await walk(full, relPath);
        else if (entry.name.endsWith('.md')) {
          const raw = await fs.readFile(full, 'utf8');
          out.push(parseNoteFile(relPath, raw));
        }
      }
    }
    await walk(notesDir, '');
    out.sort((a, b) => a.path.localeCompare(b.path));
    return out;
  }

  async function readNote(relPath: string): Promise<Note | null> {
    const file = notePath(relPath);
    try {
      const raw = await fs.readFile(file, 'utf8');
      return parseNoteFile(relPath, raw);
    } catch (err: any) {
      if (err?.code === 'ENOENT') return null;
      throw err;
    }
  }

  async function writeNote(note: Note): Promise<void> {
    await ensure();
    const file = notePath(note.path);
    await fs.mkdir(path.dirname(file), { recursive: true });
    const fm: string[] = ['---', `title: ${JSON.stringify(note.title)}`];
    if (note.tags?.length) fm.push(`tags: [${note.tags.map((t) => JSON.stringify(t)).join(', ')}]`);
    if (note.done) fm.push('done: true');
    fm.push('---');
    const body = note.body.startsWith(`# ${note.title}`) ? note.body : `# ${note.title}\n\n${note.body}`;
    await fs.writeFile(file, fm.join('\n') + '\n' + body + '\n', 'utf8');
  }

  async function deleteNote(relPath: string): Promise<void> {
    const file = notePath(relPath);
    try {
      await fs.unlink(file);
    } catch (err: any) {
      if (err?.code !== 'ENOENT') throw err;
    }
  }

  return { root, ensure, readJson, writeJson, readCollection, writeCollection, listNotes, readNote, writeNote, deleteNote };
}
