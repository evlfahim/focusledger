import type { Storage } from '../storage/storage.js';
import type { Priority } from '../model/types.js';
import { buildActionablePlan, type Plan, type TimelineItem } from '../planner/planner.js';

export interface RankedAction {
  item: TimelineItem;
  score: number;
  reasons: string[];
}

export interface NextActionResult {
  date: string;
  winner: RankedAction | null;
  ranking: RankedAction[];
}

const PRIORITY_WEIGHT: Record<Priority, number> = { urgent: 100, high: 60, medium: 30, low: 10 };

function todayLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysUntil(date: string, today: string): number {
  const a = new Date(date + 'T00:00:00').getTime();
  const b = new Date(today + 'T00:00:00').getTime();
  return Math.round((a - b) / 86400000);
}

function itemDate(item: TimelineItem): string | undefined {
  return item.due ?? item.start?.slice(0, 10);
}

/** Score a single actionable item. Notes are context, not actions. */
export function scoreAction(item: TimelineItem, today: string): RankedAction {
  const reasons: string[] = [];
  let score = 0;

  if (item.kind === 'note') {
    // Notes are context; only score if they somehow appear as actionable
    score = 1;
    reasons.push('note context');
    return { item, score, reasons };
  }

  const prio = item.priority ?? 'medium';
  const pw = PRIORITY_WEIGHT[prio] ?? PRIORITY_WEIGHT.medium;
  score += pw;
  reasons.push(`priority ${prio} (+${pw})`);

  const d = itemDate(item);
  if (d) {
    const days = daysUntil(d, today);
    if (days < 0) {
      const bonus = Math.min(80, -days * 20);
      score += bonus;
      reasons.push(`overdue by ${-days}d (+${bonus})`);
    } else if (days === 0) {
      score += 40;
      reasons.push('due today (+40)');
    } else {
      const bonus = Math.max(0, 20 - days * 5);
      score += bonus;
      reasons.push(`due in ${days}d (+${bonus})`);
    }
  } else {
    reasons.push('no due date');
  }

  const noteCount = item.notePaths?.length ?? 0;
  if (noteCount > 0) {
    const bonus = Math.min(20, noteCount * 5);
    score += bonus;
    reasons.push(`${noteCount} linked note(s) (+${bonus})`);
  }

  // Tasks outrank events slightly (execution over calendar)
  if (item.kind === 'task') {
    score += 5;
    reasons.push('task (+5)');
  }

  return { item, score, reasons };
}

/** Rank all actionable items in a plan, best first. */
export function rankActions(items: TimelineItem[], today: string = todayLocal()): RankedAction[] {
  return items
    .filter((i) => !i.done && i.kind !== 'note')
    .map((i) => scoreAction(i, today))
    .sort((a, b) => b.score - a.score || (itemDate(a.item) ?? '').localeCompare(itemDate(b.item) ?? ''));
}

/** Pick the single next action from a plan. */
export function pickNextAction(plan: Plan, today: string = todayLocal()): NextActionResult {
  const ranking = rankActions(plan.items, today);
  return { date: plan.date, winner: ranking[0] ?? null, ranking };
}

/** Build the plan from storage and pick the next action. */
export async function nextAction(storage: Storage, opts: { date?: string } = {}): Promise<NextActionResult> {
  const date = opts.date ?? todayLocal();
  const plan = await buildActionablePlan(storage, { date });
  return pickNextAction(plan, date);
}
