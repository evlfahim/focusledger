import * as http from 'node:http';
import * as path from 'node:path';
import { createStorage } from '../core/storage/storage.js';
import { renderToday } from '../core/render/render.js';
import { pickNextAction } from '../core/next/next.js';
import { buildPlan } from '../core/planner/planner.js';
import { closeAction, listProofs } from '../core/proof/proof.js';

export interface ServeOptions {
  dir?: string; // project root containing .focusledger/ (default cwd)
  port?: number; // default 4173
  host?: string; // default 127.0.0.1
}

function sendJson(res: http.ServerResponse, status: number, data: unknown): void {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function sendHtml(res: http.ServerResponse, html: string): void {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
}

function readBody(req: http.IncomingMessage, limit = 64 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function parseUrl(req: http.IncomingMessage): { pathname: string; query: URLSearchParams } {
  const u = new URL(req.url ?? '/', 'http://127.0.0.1');
  return { pathname: u.pathname, query: u.searchParams };
}

export function createServer(opts: ServeOptions = {}): http.Server {
  const root = path.resolve(opts.dir ?? process.cwd());
  const storage = createStorage(root);

  return http.createServer(async (req, res) => {
    try {
      const { pathname, query } = parseUrl(req);
      const date = query.get('date') ?? undefined;

      if (req.method === 'GET' && (pathname === '/' || pathname === '/today')) {
        const result = await renderToday(storage, { date, includeRanking: query.get('ranking') === '1' });
        return sendHtml(res, result.html);
      }

      if (req.method === 'GET' && pathname === '/api/today') {
        const result = await renderToday(storage, { date, includeRanking: true });
        return sendJson(res, 200, {
          date: result.plan.date,
          items: result.plan.items,
          next: result.next.winner ? { title: result.next.winner.item.title, score: result.next.winner.score, reasons: result.next.winner.reasons, kind: result.next.winner.item.kind } : null,
          ranking: result.next.ranking.map((r) => ({ title: r.item.title, score: r.score, reasons: r.reasons })),
          proofs: result.proofs,
        });
      }

      if (req.method === 'GET' && pathname === '/api/next') {
        const plan = await buildPlan(storage, { date });
        const next = pickNextAction(plan, date);
        return sendJson(res, 200, {
          winner: next.winner ? { id: next.winner.item.id, title: next.winner.item.title, kind: next.winner.item.kind, score: next.winner.score, reasons: next.winner.reasons } : null,
          ranking: next.ranking.map((r) => ({ id: r.item.id, title: r.item.title, score: r.score })),
        });
      }

      if (req.method === 'GET' && pathname === '/api/proofs') {
        return sendJson(res, 200, await listProofs(storage));
      }

      if (req.method === 'POST' && pathname === '/api/done') {
        const raw = await readBody(req);
        let body: any;
        try { body = JSON.parse(raw || '{}'); } catch { return sendJson(res, 400, { error: 'invalid JSON body' }); }
        const id = typeof body?.id === 'string' ? body.id : '';
        const proof = typeof body?.proof === 'string' ? body.proof : '';
        if (!id || !proof.trim()) return sendJson(res, 400, { error: 'id and proof are required' });
        try {
          const p = await closeAction(storage, id, proof);
          return sendJson(res, 200, { ok: true, proof: p });
        } catch (err: any) {
          return sendJson(res, 400, { error: err?.message ?? 'failed to close action' });
        }
      }

      if (req.method === 'GET' && pathname === '/healthz') {
        return sendJson(res, 200, { ok: true });
      }

      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'not found' }));
    } catch (err: any) {
      sendJson(res, 500, { error: err?.message ?? 'internal error' });
    }
  });
}

export async function serve(opts: ServeOptions = {}): Promise<http.Server> {
  const port = opts.port ?? 4173;
  const host = opts.host ?? '127.0.0.1';
  const server = createServer(opts);
  await new Promise<void>((resolve) => server.listen(port, host, resolve));
  const addr = server.address();
  const actual = typeof addr === 'object' && addr ? addr.port : port;
  // eslint-disable-next-line no-console
  console.log(`FocusLedger UI: http://${host}:${actual}/`);
  return server;
}

// Run directly: node dist/ui/server.js [--dir path] [--port n]
const isMain = process.argv[1] && import.meta.url === `file://${path.resolve(process.argv[1])}`;
if (isMain) {
  const argv = process.argv.slice(2);
  let dir: string | undefined;
  let port: number | undefined;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dir') dir = argv[++i];
    else if (argv[i] === '--port') port = Number(argv[++i]);
  }
  serve({ dir, port }).catch((err) => { console.error(err); process.exit(1); });
}
