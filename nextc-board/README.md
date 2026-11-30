# nextc-board

Where the project stands, read from the project's own files. A mod for Claude Code 2.1.323 or newer.

## What it shows

- **Pane, on request.** `/nextc-board` opens a pane with a header (project name, version, branch), a path line from idea to store, and three tabs: overview, tasks and quality. The pane opens only when you ask; it never opens by itself.
  - The path line comes from files alone: explore is done when `docs/proposal.md` or `docs/explore/state.json` exists, kickoff when `docs/architecture.md` or `.kickoff/state.json` exists, tasks are under way until every checkbox in `docs/tasks.md` is done, build is done once `docs/buildlog.md` has an entry and under way while its newest entry says in progress, aso is done when `aso/.pipeline-state.json` exists.
  - The tasks tab counts tasks by milestone and lists what is in progress, blocked and next.
  - The quality tab lists the review ledger (`docs/qc/critical-reviews.md`), the date of the last `CHANGELOG.md` entry, and when `docs/tasks.md` was last touched.
  - `[next task]` puts a fixed request into an empty prompt box; nothing is sent.
- **`#` typeahead.** Typing `#` in the prompt box lists up to eight open tasks from `docs/tasks.md`, after the engine's own rows; taking one writes its text into the prompt.

No row, no toast on its own, no model call.

## Command

`/nextc-board [overview | tasks | quality | off]`. With no argument it opens the pane on the last tab. Where nothing can draw, or no pane fits, it answers in text. `/clear` and a resume close the pane.

## Option

| Option | Default | Effect |
|---|---|---|
| `task_typeahead` | on | The `#` typeahead of open tasks. |

## What it reads and writes

Reads, under the git root of the session folder (or the folder itself when there is no repository): `docs/tasks.md`, `docs/buildlog.md`, `docs/qc/critical-reviews.md`, `CHANGELOG.md`, `.git/HEAD`, `pubspec.yaml`, `package.json`, `ProjectSettings/ProjectSettings.asset`, and the existence of the files named above. A file over 2 MB is skipped. While the pane is open it re-scans every 60 seconds and re-reads only files whose time or size changed. It writes nothing, in files or in stored data; its state lives for the session only.

## Install

```
claude plugin marketplace add nextc/nextc-claude
claude plugin install nextc-board@nextc-claude
```

This mod replaces part of the old `nextc-hud` plugin. If that plugin is installed, uninstall it first with `claude plugin uninstall nextc-hud@nextc-claude`: both would answer the project pane and the `#` typeahead.

## Known limits

- The pane's layout has not been seen on a real screen; the tests check what each surface is told to draw, not how it looks.
- Session-live facts (unreviewed files, proof state, live runs, agents working, cost) are not shown: the board shows only what the project's files say.
- It reads `docs/tasks.md` in the format the doc-keeper agent writes (`- [ ]`, `- [~]`, `- [!]`, `- [x]`).
