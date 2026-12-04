# FocusLedger

> A local-first focus ledger that merges calendar, tasks and notes into a one-page Today plan that ends in a single next action with a proof of done.

Task: FocusLedger: local-first focus ledger that turns calendar, tasks and notes into a one-page today plan with next action and proof; better than todo lists by ending in one next action, later an Obsidian/VS Code plugin #productivity #obsidian #web _(idea from Jarvis)_

## Why it is better than what exists
- Todo lists that stop at a checklist instead of ending in one next action
- Calendar apps that show events but never connect them to tasks or notes
- Note apps that store context but don't drive execution
- Cloud-only planners that require accounts and sync

## Features
- Local-first storage: plain JSON/Markdown files, no account, no network
- One-page Today view: events, tasks, and linked notes merged into a single timeline
- Next action engine: picks the single highest-priority action from calendar + tasks + notes
- Proof of done: each action requires a short evidence note (file, link, or sentence) to close
- Rebuildable plan: Today page is generated from source files, so edits regenerate it
- Import/export of calendar (ICS), tasks (Markdown checklist) and notes (Markdown)
- CLI plus local web UI, with core logic as a separate library
- Obsidian plugin wrapper: renders Today page inside Obsidian

## Stack
TypeScript/Node core library + plain web UI (no paid services); data as local JSON/Markdown files

## Becoming a plugin
Obsidian plugin (and later VS Code extension): the core library is a standalone npm package with zero UI dependencies; the plugin imports it and renders the Today page as a sidebar/view, reusing the same local files

## Steps
- [x] 1. Set up npm project with TypeScript, vitest, and a src/core directory separate from src/ui
- [x] 2. Define data model: Event, Task, Note, Action, Proof types with JSON schema validation
- [x] 3. Implement local storage layer: read/write JSON and Markdown files under a .focusledger/ folder
- [x] 4. Implement ICS calendar import that converts events into the unified model
- [x] 5. Implement Markdown task import that parses checkboxes and due dates
- [x] 6. Implement note linking: tasks and events can reference note files by path
- [x] 7. Build the planner: merge events, tasks and notes into a single Today timeline
- [x] 8. Build the next-action engine: rank actions by due date, priority and linked notes, output one winner
- [x] 9. Build the proof-of-done flow: closing an action requires a proof entry stored as a local file
- [x] 10. Build the one-page Today renderer: generate a single HTML/Markdown page from the plan
- [x] 11. Build the CLI: focusledger today, focusledger next, focusledger done <id> --proof <text>
- [x] 12. Build the local web UI: serve the one-page Today view on localhost
- [x] 13. Add tests for planner, next-action engine and proof flow; run vitest
- [x] 14. Write README with how to run the CLI/UI and how to wrap the core as an Obsidian plugin
- [ ] 15. Add main/exports/types to package.json so `import 'focusledger'` resolves to dist/
- [ ] 16. Fix README import examples to match actual signatures (importIcsFile(filePath), importMarkdownTasksFile(filePath))
- [ ] 17. Make Markdown task parser accept #high/#medium/#low (and document priority syntax)
- [ ] 18. Validate `done <id>` against existing events/tasks and mark events/notes done or reject unknown ids
