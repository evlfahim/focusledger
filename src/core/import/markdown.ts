import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import type { Priority, Task } from '../model/types.js';

const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent'];

function hashId(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function normalizeDate(raw: string): string | null {
  const v = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return v;
  const d = new Date(v);
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return null;
}

/** Parse a single markdown line into a Task, or null if not a checkbox line. */
export function parseTaskLine(line: string, source?: string): Task | null {
  const m = line.match(/^\s*[-*+]\s+\[( |x|X)\]\s+(.*)$/);
  if (!m) return null;
  const done = m[1] !== ' ';
  let rest = m[2] ?? '';

  // Extract due date: "due: 2026-12-05", "due 2026-12-05", "@due(2026-12-05)"
  let due: string | undefined;
  const dueMatch = rest.match(/(?:due:?|@due\()\s*([0-9]{4}-[0-9]{2}-[0-9]{2}(?:T[0-9:]{5,})?|[0-9]{4}-[0-9]{2}-[0-9]{2}[^\s)]*)/i);
  if (dueMatch) {
    const norm = normalizeDate(dueMatch[1] ?? '');
    if (norm) due = norm;
    rest = rest.replace(dueMatch[0], ' ');
  }

  // Extract priority: "!urgent"/"#urgent", "!high"/"#high", "!medium"/"#medium", "!low"/"#low"
  let priority: Priority | undefined;
  const pMatch = rest.match(/(?:^|\s)[!#](urgent|high|medium|low)\b/i);
  if (pMatch) {
    priority = pMatch[1]!.toLowerCase() as Priority;
    rest = rest.replace(pMatch[0], ' ');
  }

  // Extract note links [[note]]
  const notePaths = [...rest.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]+)?\]\]/g)].map((x) => (x[1] ?? '').trim()).filter(Boolean);
  rest = rest.replace(/\[\[[^\]]+\]\]/g, ' ');

  const title = rest.replace(/\s+/g, ' ').trim();
  if (!title) return null;

  const id = `md-${hashId(`${title}|${due ?? ''}`)}`;
  const task: Task = { id, title, done };
  if (due) task.due = due;
  if (priority) task.priority = priority;
  if (notePaths.length) task.notePaths = notePaths;
  if (source) task.source = source;
  return task;
}

export function parseMarkdownTasks(text: string, source?: string): Task[] {
  const tasks: Task[] = [];
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  for (const line of lines) {
    const t = parseTaskLine(line, source);
    if (t) tasks.push(t);
  }
  return tasks;
}

export async function importMarkdownTasksFile(filePath: string): Promise<Task[]> {
  const text = await fs.readFile(filePath, 'utf8');
  return parseMarkdownTasks(text, filePath);
}

export async function importMarkdownTasks(rootDir: string, relPath: string): Promise<Task[]> {
  const full = path.isAbsolute(relPath) ? relPath : path.join(rootDir, relPath);
  return importMarkdownTasksFile(full);
}
