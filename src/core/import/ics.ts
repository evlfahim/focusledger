import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import type { Event } from '../model/types.js';

/** Unfold continuation lines (RFC 5545 §3.1). */
function unfold(text: string): string[] {
  const raw = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const lines: string[] = [];
  for (const line of raw) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && lines.length) {
      lines[lines.length - 1] = lines[lines.length - 1]! + line.slice(1);
    } else {
      lines.push(line);
    }
  }
  return lines.filter((l) => l.length > 0);
}

function parseProp(line: string): { name: string; params: Record<string, string>; value: string } | null {
  const idx = line.indexOf(':');
  if (idx === -1) return null;
  const head = line.slice(0, idx);
  const value = line.slice(idx + 1);
  const parts = head.split(';');
  const name = (parts[0] ?? '').toUpperCase();
  const params: Record<string, string> = {};
  for (const p of parts.slice(1)) {
    const eq = p.indexOf('=');
    if (eq === -1) continue;
    const k = p.slice(0, eq).toUpperCase();
    let v = p.slice(eq + 1);
    if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
    params[k] = v;
  }
  return { name, params, value };
}

function unescapeText(v: string): string {
  return v.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');
}

function parseDateTime(value: string, params: Record<string, string>): { iso: string; allDay: boolean } | null {
  const v = value.trim();
  if (/^\d{8}$/.test(v)) {
    // DATE
    const y = v.slice(0, 4), mo = v.slice(4, 6), d = v.slice(6, 8);
    return { iso: `${y}-${mo}-${d}`, allDay: true };
  }
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  const iso = `${y}-${mo}-${d}T${h}:${mi}:${s}${z ? 'Z' : ''}`;
  return { iso, allDay: false };
}

function uidToId(uid: string): string {
  // Deterministic, filesystem-safe id from a UID
  return uid.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 200);
}

export function parseIcs(text: string): Event[] {
  const lines = unfold(text);
  const events: Event[] = [];
  let cur: Record<string, { name: string; params: Record<string, string>; value: string }[]> = {};
  let inEvent = false;

  const flush = () => {
    if (!inEvent) return;
    inEvent = false;
    const get = (n: string) => (cur[n] ?? [])[0];
    const dtStart = get('DTSTART');
    if (!dtStart) return;
    const start = parseDateTime(dtStart.value, dtStart.params);
    if (!start) return;
    const dtEnd = get('DTEND');
    let end: string | undefined;
    let allDay = start.allDay;
    if (dtEnd) {
      const e = parseDateTime(dtEnd.value, dtEnd.params);
      if (e) { end = e.iso; if (e.allDay) allDay = true; }
    }
    const summary = get('SUMMARY');
    const location = get('LOCATION');
    const description = get('DESCRIPTION');
    const uid = get('UID');
    const title = summary ? unescapeText(summary.value) : '(untitled)';
    const id = uid ? uidToId(uid.value) : `ics-${start.iso}-${title}`.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 200);
    const ev: Event = { id, title, start: start.iso, allDay };
    if (end) ev.end = end;
    if (location) ev.location = unescapeText(location.value);
    if (description) ev.notes = unescapeText(description.value);
    ev.source = 'ics';
    events.push(ev);
    cur = {};
  };

  for (const line of lines) {
    const upper = line.toUpperCase();
    if (upper === 'BEGIN:VEVENT') { inEvent = true; cur = {}; continue; }
    if (upper === 'END:VEVENT') { flush(); continue; }
    if (!inEvent) continue;
    const p = parseProp(line);
    if (!p) continue;
    (cur[p.name] ??= []).push(p);
  }
  flush();
  return events;
}

export async function importIcsFile(filePath: string): Promise<Event[]> {
  const text = await fs.readFile(filePath, 'utf8');
  return parseIcs(text);
}

export async function importIcs(rootDir: string, icsPath: string): Promise<Event[]> {
  const full = path.isAbsolute(icsPath) ? icsPath : path.join(rootDir, icsPath);
  return importIcsFile(full);
}
