# FocusLedger

**A local-first focus ledger that merges calendar, tasks and notes into a one-page Today plan that ends in a single next action with a proof of done.** No account, no network — everything lives in plain JSON/Markdown files under `.focusledger/`.

## Why FocusLedger?

| | Todo lists | Calendar apps | Note apps | Cloud planners | **FocusLedger** |
|---|---|---|---|---|---|
| Ends in one next action | ✗ | ✗ | ✗ | ✗ | ✅ |
| Merges calendar + tasks + notes | ✗ | ✗ | ✗ | partial | ✅ |
| Proof of done | ✗ | ✗ | ✗ | ✗ | ✅ |
| Local-first, no account | ✗ | ✗ | partial | ✗ | ✅ |
| Rebuildable from source files | ✗ | ✗ | ✗ | ✗ | ✅ |

- **Todo lists** stop at a checklist — FocusLedger ends in **one** next action.
- **Calendar apps** show events but never connect them to tasks or notes.
- **Note apps** store context but don't drive execution.
- **Cloud-only planners** require accounts and sync — FocusLedger is local-first.

## Features

- Local-first storage: plain JSON/Markdown files under `.focusledger/`
- One-page Today view: events, tasks and linked notes merged into a single timeline
- Next-action engine: ranks by due date, priority and linked notes, outputs one winner
- Proof of done: closing an action requires a short evidence note (file, link or sentence)
- Rebuildable plan: the Today page is generated from source files
- Import/export: calendar (ICS), tasks (Markdown checklist), notes (Markdown)
- CLI + local web UI, with the core as a separate UI-agnostic library
- Obsidian plugin path: the core is a standalone npm package with zero UI dependencies

## Install & run

Requires Node >= 18.

```sh
npm install
npm run build      # compiles src/ -> dist/
npm test           # vitest
npm run typecheck  # tsc --noEmit
```

### CLI

```sh
focusledger today                 # Today plan as Markdown
focusledger today --html          # Today plan as self-contained HTML
focusledger today --ranking       # include full action ranking
focusledger today --date 2026-12-06
focusledger next                  # the single next action + score/reasons
focusledger done <id> --proof "shipped in PR #42"
focusledger serve --port 4173     # local web UI
```

Global flags: `--dir <path>` (project root, default cwd), `--date <YYYY-MM-DD>`.

`done` validates the id against events/tasks/notes (bare ids like `t1` and prefixed ids like `task-t1`, `event-e1`, `note-n1` all work). Unknown ids exit with code 2. Closing a task/event/note marks it done (events and notes persist via JSON/frontmatter).

### Web UI

```sh
npm run serve        # http://127.0.0.1:4173/
```

Endpoints: `GET /` (Today page), `GET /api/today`, `GET /api/next`, `GET /api/proofs`, `POST /api/done` (`{ "id": "<actionId>", "proof": "<text>" }`), `GET /healthz`.

### Importing data

```ts
import { importIcsFile, importMarkdownTasksFile, importIcs, importMarkdownTasks } from 'focusledger';

await importIcsFile('calendar.ics');
await importMarkdownTasksFile('tasks.md');

// or relative to a root dir:
// await importIcs(rootDir, 'calendar.ics');
// await importMarkdownTasks(rootDir, 'tasks.md');
```

### Markdown task syntax

```md
- [ ] Write report due: 2026-12-10 #high [[notes/report]]
- [x] Ship it !urgent
```

- Checkbox: `- [ ]` (open) / `- [x]` (done)
- Due date: `due: YYYY-MM-DD`, `due YYYY-MM-DD`, or `@due(YYYY-MM-DD)`
- Priority: `#high`, `#medium`, `#low`, `#urgent` (or `!high`, `!medium`, `!low`, `!urgent`)
- Note links: `[[note-path]]`

## Data layout

```
.focusledger/
  events.json      # calendar events (unified model)
  tasks.json       # tasks (unified model)
  notes/           # Markdown notes
  proofs/          # proof-of-done JSON files
```

## Core library

`src/core` is a UI-agnostic TypeScript library (zero UI dependencies). Public API is exported from the package root:

- **Model**: `Event`, `Task`, `Note`, `Action`, `Proof` types + JSON-schema validation
- **Storage**: `createStorage(rootDir)` — JSON/Markdown read/write under `.focusledger/`
- **Import**: `parseIcs` / `importIcsFile`, `parseMarkdownTasks` / `importMarkdownTasksFile`
- **Linking**: `resolveNoteRefs`, `linkTask`, `linkEvent`, `linkNote`
- **Planner**: `buildPlan`, `buildActionablePlan` — merge events/tasks/notes into a Today timeline
- **Next action**: `pickNextAction`, `rankActions`, `scoreAction`
- **Proof**: `closeAction`, `listProofs`, `getProof`, `classifyProof`
- **Render**: `renderMarkdown`, `renderHtml`, `renderToday`

```ts
import { createStorage, renderToday, pickNextAction, closeAction } from 'focusledger';

const storage = createStorage(process.cwd());
const { markdown, html, next, plan } = await renderToday(storage);
const winner = await pickNextAction(storage);
await closeAction(storage, winner.id, 'shipped in PR #42');
```

## Becoming a plugin

The core is a standalone npm package with zero UI dependencies, so an Obsidian plugin can import it directly and render the Today page inside Obsidian:

1. `npm install focusledger` (or `npm link` / copy `dist/` into the plugin).
2. In the plugin's `main.ts`, point the storage at the vault root:

   ```ts
   import { createStorage, renderHtml, pickNextAction } from 'focusledger';

   const storage = createStorage(this.app.vault.adapter.basePath); // vault root
   const { html } = await renderToday(storage);
   ```

3. Render `html` (or `markdown`) in a sidebar view / modal / leaf using Obsidian's `MarkdownRenderer` or a `<div>` in a custom view.
4. For the next action, call `pickNextAction(storage)` and show the winner in the status bar or a ribbon tooltip.
5. For proof of done, call `closeAction(storage, id, proofText)` from a command palette entry ("FocusLedger: Mark done").

Because the core reads/writes plain files under `.focusledger/`, the plugin and the CLI/UI share the same data — edits in one are visible in the others.

## Project layout

```
src/core/    # UI-agnostic library (model, storage, import, linking, planner, next, proof, render)
src/cli/     # focusledger CLI (bin)
src/ui/      # local web UI (plain Node http server)
```

## License

MIT
