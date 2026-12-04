import { describe, it, expect } from 'vitest';
import { parseMarkdownTasks, parseTaskLine } from './markdown.js';

describe('parseTaskLine', () => {
  it('parses unchecked task', () => {
    const t = parseTaskLine('- [ ] Buy milk');
    expect(t).not.toBeNull();
    expect(t!.done).toBe(false);
    expect(t!.title).toBe('Buy milk');
  });

  it('parses checked task', () => {
    const t = parseTaskLine('- [x] Ship it');
    expect(t!.done).toBe(true);
  });

  it('extracts due date', () => {
    const t = parseTaskLine('- [ ] Write report due: 2026-12-10');
    expect(t!.due).toBe('2026-12-10');
    expect(t!.title).toBe('Write report');
  });

  it('extracts priority', () => {
    const t = parseTaskLine('- [ ] Fix bug !urgent');
    expect(t!.priority).toBe('urgent');
    expect(t!.title).toBe('Fix bug');
  });

  it('extracts note links', () => {
    const t = parseTaskLine('- [ ] Read [[notes/spec]]');
    expect(t!.notePaths).toEqual(['notes/spec']);
    expect(t!.title).toBe('Read');
  });

  it('returns null for non-checkbox lines', () => {
    expect(parseTaskLine('just a paragraph')).toBeNull();
    expect(parseTaskLine('- not a task')).toBeNull();
  });

  it('returns null for empty task', () => {
    expect(parseTaskLine('- [ ]')).toBeNull();
  });
});

describe('parseMarkdownTasks', () => {
  it('parses multiple tasks from a document', () => {
    const md = `# Plan
- [ ] Task one due: 2026-12-10
- [x] Task two !high
some text
- [ ] Task three [[note-a]]
`;
    const tasks = parseMarkdownTasks(md, 'tasks.md');
    expect(tasks).toHaveLength(3);
    expect(tasks[0]!.title).toBe('Task one');
    expect(tasks[0]!.due).toBe('2026-12-10');
    expect(tasks[1]!.done).toBe(true);
    expect(tasks[1]!.priority).toBe('high');
    expect(tasks[2]!.notePaths).toEqual(['note-a']);
    expect(tasks[0]!.source).toBe('tasks.md');
  });

  it('generates deterministic ids', () => {
    const a = parseMarkdownTasks('- [ ] Same task');
    const b = parseMarkdownTasks('- [ ] Same task');
    expect(a[0]!.id).toBe(b[0]!.id);
  });
});

describe('priority syntax', () => {
  it('parses #high/#medium/#low/#urgent', () => {
    expect(parseTaskLine('- [ ] Task A #high')!.priority).toBe('high');
    expect(parseTaskLine('- [ ] Task B #medium')!.priority).toBe('medium');
    expect(parseTaskLine('- [ ] Task C #low')!.priority).toBe('low');
    expect(parseTaskLine('- [ ] Task D #urgent')!.priority).toBe('urgent');
  });

  it('strips #priority from title', () => {
    const t = parseTaskLine('- [ ] Task A #high due: 2026-12-05');
    expect(t!.title).toBe('Task A');
    expect(t!.due).toBe('2026-12-05');
  });

  it('does not treat #42 as priority', () => {
    const t = parseTaskLine('- [ ] Fix bug #42');
    expect(t!.priority).toBeUndefined();
    expect(t!.title).toContain('#42');
  });
});
