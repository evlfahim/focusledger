import { describe, it, expect } from 'vitest';
import { parseIcs } from './ics.js';

const SAMPLE = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Test//EN
BEGIN:VEVENT
UID:abc-123
DTSTART:20261210T090000Z
DTEND:20261210T100000Z
SUMMARY:Standup
LOCATION:Room 1
DESCRIPTION:Daily sync\\, with notes
END:VEVENT
BEGIN:VEVENT
UID:allday-1
DTSTART;VALUE=DATE:20261211
DTEND;VALUE=DATE:20261212
SUMMARY:Holiday
END:VEVENT
BEGIN:VEVENT
UID:folded-1
DTSTART:20261212T140000Z
SUMMARY:A very long title that is folded across 
 two lines
END:VEVENT
END:VCALENDAR
`;

describe('parseIcs', () => {
  it('parses timed events with uid, location, description', () => {
    const events = parseIcs(SAMPLE);
    expect(events).toHaveLength(3);
    const e = events[0]!;
    expect(e.id).toBe('abc-123');
    expect(e.title).toBe('Standup');
    expect(e.start).toBe('2026-12-10T09:00:00Z');
    expect(e.end).toBe('2026-12-10T10:00:00Z');
    expect(e.allDay).toBe(false);
    expect(e.location).toBe('Room 1');
    expect(e.notes).toBe('Daily sync, with notes');
    expect(e.source).toBe('ics');
  });

  it('parses all-day events', () => {
    const events = parseIcs(SAMPLE);
    const e = events[1]!;
    expect(e.start).toBe('2026-12-11');
    expect(e.end).toBe('2026-12-12');
    expect(e.allDay).toBe(true);
  });

  it('unfolds continuation lines', () => {
    const events = parseIcs(SAMPLE);
    expect(events[2]!.title).toBe('A very long title that is folded across two lines');
  });

  it('skips events without DTSTART', () => {
    const events = parseIcs('BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:No start\nEND:VEVENT\nEND:VCALENDAR');
    expect(events).toHaveLength(0);
  });
});
