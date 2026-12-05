#!/usr/bin/env node
import * as path from 'node:path';
import { createStorage } from '../core/storage/storage.js';
import { renderToday } from '../core/render/render.js';
import { pickNextAction } from '../core/next/next.js';
import { buildPlan } from '../core/planner/planner.js';
import { closeAction } from '../core/proof/proof.js';
import { serve } from '../ui/server.js';

const USAGE = `focusledger — local-first focus ledger

Usage:
  focusledger today [--date YYYY-MM-DD] [--html] [--ranking] [--dir <path>]
  focusledger next [--date YYYY-MM-DD] [--dir <path>]
  focusledger done <id> --proof <text> [--dir <path>]
  focusledger serve [--dir <path>] [--port <n>]

Options:
  --dir <path>   Project root containing .focusledger/ (default: cwd)
  --date <date>  Date to plan for (default: today)
  --html         Print HTML instead of Markdown (today)
  --ranking      Include full ranking (today)
  --proof <text> Proof text (done)
  --port <n>     Port for serve (default 4173)
  -h, --help     Show this help
`;

interface ParsedArgs {
  positional: string[];
  flags: Record<string, string | boolean>;
}

function parseArgs(argv: string[]): ParsedArgs {
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq !== -1) {
        flags[a.slice(2, eq)] = a.slice(eq + 1);
      } else if (i + 1 < argv.length && !argv[i + 1]!.startsWith('--')) {
        flags[a.slice(2)] = argv[++i]!;
      } else {
        flags[a.slice(2)] = true;
      }
    } else if (a === '-h') {
      flags.help = true;
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

function flagString(flags: Record<string, string | boolean>, name: string): string | undefined {
  const v = flags[name];
  return typeof v === 'string' ? v : undefined;
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const { positional, flags } = parseArgs(argv);
  const cmd = positional[0];

  if (flags.help || !cmd || cmd === 'help') {
    process.stdout.write(USAGE);
    return cmd ? 0 : 1;
  }

  const dir = path.resolve(flagString(flags, 'dir') ?? process.cwd());
  const storage = createStorage(dir);
  const date = flagString(flags, 'date');

  if (cmd === 'today') {
    const result = await renderToday(storage, {
      date,
      includeRanking: flags.ranking === true || flags.ranking === 'true',
    });
    process.stdout.write(flags.html ? result.html : result.markdown);
    return 0;
  }

  if (cmd === 'next') {
    const plan = await buildPlan(storage, { date });
    const next = pickNextAction(plan, date);
    if (!next.winner) {
      process.stdout.write('No actionable items.\n');
      return 0;
    }
    const w = next.winner;
    process.stdout.write(`${w.item.title}\n`);
    process.stdout.write(`  kind: ${w.item.kind}  score: ${w.score}\n`);
    process.stdout.write(`  ${w.reasons.join('; ')}\n`);
    return 0;
  }

  if (cmd === 'serve') {
    const port = flagString(flags, 'port');
    await serve({ dir, port: port ? Number(port) : undefined });
    return new Promise<number>(() => {}); // keep process alive

  }

  if (cmd === 'done') {
    const id = positional[1];
    const proof = flagString(flags, 'proof');
    if (!id) {
      process.stderr.write('Error: done requires an action id\n');
      return 2;
    }
    if (!proof) {
      process.stderr.write('Error: done requires --proof <text>\n');
      return 2;
    }
    try {
      const p = await closeAction(storage, id, proof);
      process.stdout.write(`Done: ${id} (proof ${p.kind}, id ${p.id})\n`);
      return 0;
    } catch (err: any) {
      process.stderr.write(`Error: ${err?.message ?? err}\n`);
      return 2;
    }
  }

  process.stderr.write(`Unknown command: ${cmd}\n\n${USAGE}`);
  return 2;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    process.stderr.write(`Error: ${err?.message ?? err}\n`);
    process.exit(1);
  },
);
