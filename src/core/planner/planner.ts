import type { Storage } from '../storage/storage.js';
import type { Event, Note, Priority, Task } from '../model/types.js';

export interface TimelineItem {
  kind: 'event' | 'task' | 'note';
  id: string;
  title: string;
  start?: string;
  end?: string;
  allDay?: boolean;
  due?: string;
  priority?: Priority;
  done: boolean;
  notePaths?: string[];
  sourceId: string;
}

export interface Plan {
  date: string; // YYYY-MM-DD
  items: TimelineItem[];
}

export interface PlanOptions {
  date?: string; // YYYY-MM-DD, defaults to today (local)
  events?: Event[];
  tasks?: Task[];
  notes?: Note[];
  includeNotes?: boolean; // include linked notes as timeline items (default true)
}

function todayLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dateOf(iso: string): string {
  return iso.slice(0, 10);
}

function eventOnDate(e: Event, date: string): boolean {
  const start = dateOf(e.start);
  if (e.allDay) return start === date;
  const end = e.end ? dateOf(e.end) : start;
  return start <= date && end >= date;
}

function taskOnDate(t: Task, date: string): boolean {
  if (!t.due) return false;
  return dateOf(t.due) <= date; // due today or overdue
}

function itemTime(item: TimelineItem): string {
  return item.start ?? item.due ?? '9999-12-31';
}

function compareItems(a: TimelineItem, b: TimelineItem): number {
  const ta = itemTime(a);
  const tb = itemTime(b);
  if (ta !== tb) return ta < tb ? -1 : 1;
  const order = { event: 0, task: 1, note: 2 } as const;
  return order[a.kind] - order[b.kind];
}

/** Build the merged Today plan from events, tasks and notes. */
export async function buildPlan(storage: Storage, opts: PlanOptions = {}): Promise<Plan> {
  const date = opts.date ?? todayLocal();
  const events = opts.events ?? await storage.readCollection<Event>('events');
  const tasks = opts.tasks ?? await storage.readCollection<Task>('tasks');
  const notes = opts.notes ?? await storage.listNotes();

  const items: TimelineItem[] = [];

  for (const e of events) {
    if (!eventOnDate(e, date)) continue;
    items.push({
      kind: 'event',
      id: `event-${e.id}`,
      title: e.title,
      start: e.start,
      end: e.end,
      allDay: e.allDay,
      done: e.done ?? false,
      notePaths: e.notePaths,
      sourceId: e.id,
    });
  }

  for (const t of tasks) {
    if (!taskOnDate(t, date)) continue;
    items.push({
      kind: 'task',
      id: `task-${t.id}`,
      title: t.title,
      due: t.due,
      priority: t.priority,
      done: t.done,
      notePaths: t.notePaths,
      sourceId: t.id,
    });
  }

  if (opts.includeNotes !== false) {
    // Notes linked from today's events/tasks
    const linked = new Set<string>();
    for (const item of items) {
      for (const p of item.notePaths ?? []) linked.add(p);
    }
    const byPath = new Map(notes.map((n) => [n.path, n]));
    for (const p of linked) {
      const n = byPath.get(p);
      if (!n) continue;
      items.push({
        kind: 'note',
        id: `note-${n.id}`,
        title: n.title,
        done: n.done ?? false,
        notePaths: [n.path],
        sourceId: n.id,
      });
    }
  }

  items.sort(compareItems);
  return { date, items };
}

/** Convenience: build a plan and return only the actionable (not done) items. */
export async function buildActionablePlan(storage: Storage, opts: PlanOptions = {}): Promise<Plan> {
  const plan = await buildPlan(storage, opts);
  return { date: plan.date, items: plan.items.filter((i) => !i.done) };
}
