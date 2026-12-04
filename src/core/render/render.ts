import type { Storage } from '../storage/storage.js';
import { buildPlan, type Plan, type TimelineItem } from '../planner/planner.js';
import { pickNextAction, type NextActionResult } from '../next/next.js';
import { listProofs } from '../proof/proof.js';
import type { Proof } from '../model/types.js';

export interface RenderOptions {
  date?: string;
  includeRanking?: boolean; // include full ranking (default false)
  includeProofs?: boolean; // include proofs section (default true)
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function fmtTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function itemTimeLabel(item: TimelineItem): string {
  if (item.kind === 'event') {
    if (item.allDay) return 'all day';
    const s = fmtTime(item.start);
    const e = item.end ? fmtTime(item.end) : '';
    return e ? `${s}–${e}` : s;
  }
  if (item.due) return `due ${item.due.slice(0, 10)}`;
  return '';
}

function priorityBadge(p?: string): string {
  if (!p) return '';
  return p;
}

function itemLine(item: TimelineItem): string {
  const time = itemTimeLabel(item);
  const prio = priorityBadge(item.priority);
  const mark = item.done ? 'x' : ' ';
  const badges = [time, prio ? `[${prio}]` : ''].filter(Boolean).join(' ');
  const notes = (item.notePaths ?? []).length ? ` — notes: ${item.notePaths!.join(', ')}` : '';
  return `- [${mark}] ${item.title}${badges ? ` (${badges})` : ''}${notes}`;
}

function proofsFor(proofs: Proof[], item: TimelineItem): Proof[] {
  return proofs.filter((p) => p.actionId === item.id || p.actionId === item.sourceId);
}

/** Render the plan as a single Markdown page. */
export function renderMarkdown(plan: Plan, next: NextActionResult | null, proofs: Proof[] = [], opts: RenderOptions = {}): string {
  const lines: string[] = [];
  lines.push(`# Today — ${plan.date}`);
  lines.push('');
  const winner = next?.winner ?? null;
  if (winner) {
    lines.push(`## Next action`);
    lines.push('');
    lines.push(`**${winner.item.title}**`);
    lines.push('');
    lines.push(`_${winner.reasons.join('; ')}_`);
    lines.push('');
  } else {
    lines.push(`## Next action`);
    lines.push('');
    lines.push('_No actionable items — enjoy the day._');
    lines.push('');
  }
  lines.push(`## Timeline`);
  lines.push('');
  if (plan.items.length === 0) {
    lines.push('_Nothing scheduled._');
    lines.push('');
  } else {
    for (const item of plan.items) lines.push(itemLine(item));
    lines.push('');
  }
  if (opts.includeRanking && next && next.ranking.length > 1) {
    lines.push(`## Ranking`);
    lines.push('');
    next.ranking.forEach((r, i) => {
      lines.push(`${i + 1}. ${r.item.title} — score ${r.score} (${r.reasons.join('; ')})`);
    });
    lines.push('');
  }
  if (opts.includeProofs !== false && proofs.length > 0) {
    lines.push(`## Proofs`);
    lines.push('');
    for (const p of proofs) {
      lines.push(`- **${p.actionId}** (${p.kind}): ${p.text} _(${p.createdAt})_`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

/** Render the plan as a single self-contained HTML page. */
export function renderHtml(plan: Plan, next: NextActionResult | null, proofs: Proof[] = [], opts: RenderOptions = {}): string {
  const winner = next?.winner ?? null;
  const itemsHtml = plan.items.map((item) => {
    const time = itemTimeLabel(item);
    const prio = item.priority ? `<span class="badge badge-${esc(item.priority)}">${esc(item.priority)}</span>` : '';
    const notes = (item.notePaths ?? []).length
      ? `<div class="notes">notes: ${item.notePaths!.map((p) => `<code>${esc(p)}</code>`).join(' ')}</div>`
      : '';
    const done = item.done ? ' done' : '';
    return `<li class="item${done}">
      <div class="item-head"><span class="kind kind-${esc(item.kind)}">${esc(item.kind)}</span>
      <span class="title">${esc(item.title)}</span>${prio}</div>
      <div class="meta">${esc(time)}</div>${notes}</li>`;
  }).join('\n');

  const winnerHtml = winner
    ? `<div class="next"><div class="next-label">Next action</div><div class="next-title">${esc(winner.item.title)}</div><div class="next-reasons">${esc(winner.reasons.join('; '))}</div></div>`
    : `<div class="next"><div class="next-label">Next action</div><div class="next-title">Nothing actionable</div></div>`;

  const rankingHtml = opts.includeRanking && next && next.ranking.length > 1
    ? `<h2>Ranking</h2><ol class="ranking">${next.ranking.map((r) => `<li>${esc(r.item.title)} — <code>${r.score}</code> <span class="reasons">${esc(r.reasons.join('; '))}</span></li>`).join('')}</ol>`
    : '';

  const proofsHtml = opts.includeProofs !== false && proofs.length > 0
    ? `<h2>Proofs</h2><ul class="proofs">${proofs.map((p) => `<li><strong>${esc(p.actionId)}</strong> <span class="kind">${esc(p.kind)}</span> — ${esc(p.text)} <em>${esc(p.createdAt)}</em></li>`).join('')}</ul>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Today — ${esc(plan.date)}</title>
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body { max-width: 760px; margin: 0 auto; padding: 2rem 1.25rem 4rem; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; line-height: 1.5; }
  h1 { font-size: 1.6rem; margin: 0 0 1rem; }
  h2 { font-size: 1rem; text-transform: uppercase; letter-spacing: .08em; opacity: .7; margin: 2rem 0 .5rem; }
  .next { border: 2px solid #4f46e5; border-radius: 12px; padding: 1rem 1.25rem; margin: 1rem 0; background: color-mix(in srgb, #4f46e5 8%, transparent); }
  .next-label { font-size: .7rem; text-transform: uppercase; letter-spacing: .1em; opacity: .7; }
  .next-title { font-size: 1.25rem; font-weight: 700; margin: .25rem 0; }
  .next-reasons { font-size: .8rem; opacity: .75; }
  ul.timeline { list-style: none; padding: 0; margin: 0; }
  li.item { border-bottom: 1px solid color-mix(in srgb, currentColor 12%, transparent); padding: .6rem 0; }
  li.item.done { opacity: .45; text-decoration: line-through; }
  .item-head { display: flex; align-items: center; gap: .5rem; }
  .kind { font-size: .65rem; text-transform: uppercase; letter-spacing: .08em; padding: .1rem .4rem; border-radius: 4px; background: color-mix(in srgb, currentColor 12%, transparent); }
  .title { font-weight: 600; }
  .meta { font-size: .8rem; opacity: .65; margin-top: .15rem; }
  .notes { font-size: .75rem; opacity: .75; margin-top: .25rem; }
  .badge { font-size: .65rem; padding: .1rem .4rem; border-radius: 4px; background: #f59e0b33; color: inherit; }
  .badge-urgent { background: #ef444433; } .badge-high { background: #f59e0b33; }
  .ranking { padding-left: 1.25rem; font-size: .9rem; }
  .reasons { opacity: .65; font-size: .8rem; }
  .proofs li { margin: .35rem 0; font-size: .9rem; }
  code { background: color-mix(in srgb, currentColor 10%, transparent); padding: .05rem .3rem; border-radius: 4px; font-size: .85em; }
</style>
</head>
<body>
<h1>Today — ${esc(plan.date)}</h1>
${winnerHtml}
<h2>Timeline</h2>
${plan.items.length === 0 ? '<p><em>Nothing scheduled.</em></p>' : `<ul class="timeline">${itemsHtml}</ul>`}
${rankingHtml}
${proofsHtml}
</body>
</html>
`;
}

/** Build the plan from storage and render it. */
export async function renderToday(
  storage: Storage,
  opts: RenderOptions = {},
): Promise<{ plan: Plan; next: NextActionResult; proofs: Proof[]; markdown: string; html: string }> {
  const d = new Date();
  const local = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const date = opts.date ?? local;
  const plan = await buildPlan(storage, { date });
  const next = pickNextAction(plan, date);
  const proofs = opts.includeProofs === false ? [] : await listProofs(storage);
  const markdown = renderMarkdown(plan, next, proofs, opts);
  const html = renderHtml(plan, next, proofs, opts);
  return { plan, next, proofs, markdown, html };
}
