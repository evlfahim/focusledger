# Changelog

## 0.1.0

Initial release.

- Local-first storage: plain JSON/Markdown files under `.focusledger/`
- Data model: Event, Task, Note, Action, Proof types with JSON-schema validation
- ICS calendar import (`parseIcs` / `importIcsFile`)
- Markdown task import (`parseMarkdownTasks` / `importMarkdownTasksFile`): checkboxes, due dates, `#high/#medium/#low/#urgent` (and `!` variants) priorities, `[[note]]` links
- Note linking: tasks and events reference note files by path
- Planner: merges events, tasks and notes into a single Today timeline
- Next-action engine: ranks by due date, priority and linked notes; outputs one winner
- Proof of done: closing an action requires a proof entry stored as a local file
- One-page Today renderer: Markdown and self-contained HTML
- CLI: `focusledger today`, `focusledger next`, `focusledger done <id> --proof <text>`, `focusledger serve`
- Local web UI: one-page Today view on localhost with JSON API
- Core as a standalone npm package (`main`/`types`/`exports`) for Obsidian plugin reuse
