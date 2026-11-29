# CHANGELOG.md Rules

> Owner: `rules/nextc-claude/git-workflow.md`. Read by the main thread before a commit and by the `doc-keeper` agent.

How to keep a project's root `CHANGELOG.md`. Read it when updating the changelog before a commit or during a docs sync.

## Audience and form

`CHANGELOG.md` at the project root is technical and complete; its readers are developers, contributors and integrators.

- Group entries under today's date heading (`## YYYY-MM-DD`), then by Added, Changed, Fixed, Removed (and Perf, Deprecated, Security when they apply).
- If today's section already exists, append to it.
- Explain what changed and why, not raw commit messages. Technical detail is expected: name the files, modules, flags, APIs, agents, skills and hooks involved.
- Refactors, chores and internal changes belong in Changed or an Internal/Tooling section; they are never left out.
- Never rewrite history; only append.

## Completeness

Every change in the covered range is represented: features, fixes, refactors, performance, chore, docs, config, tooling, infra. Nothing is too small to mention. Group related commits into one entry; never drop one silently.

Audit against commit stats, not commit subjects:

```bash
git log <last-ref>..HEAD --stat
```

Every file touched must be reflected in the log, directly or as part of a group. For a commit with a vague subject (`fix`, `chore`, `wip`, `cleanup`, `refactor`, `minor`), read the diff (`git show <hash>`) and describe what it does, not what the subject says. Uncommitted changes about to be committed count too: read `git diff --stat` and `git status --short`.

## Real data only

Every entry is checked against the diff, the log or the files this session. No invented versions, counts or dates; write `*(unverified — needs check)*` or leave it out.

## User-facing changelog

`docs/changelog.md`, when a project keeps one, is separate: user-facing language, short entries ("Added room sharing"), grouped by version or date, append-only. `doc-keeper` maintains it.
