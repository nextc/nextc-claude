# nextc-context

The context window at a glance, as one row above the prompt, with two prepared actions and a handoff file written once when context gets tight. It raises no toast for crossing a threshold: the row's colour and buttons carry the signal.

## What it shows

```
☀ ctx 23% (46k of 200k) · ~$3.10 est · +12k last turn · 5h 23% · wk 41% · ▃▅▆█▆
```

| Segment | Meaning |
|---|---|
| icon | Follows the row's level: sun below half of `heavy_percent`, cloud below heavy, rain at heavy, lightning at act now |
| `ctx 23% (46k of 200k)` | Context used, against the model's full window, as the status line measures it |
| `N compactions` | Drawn from the first compaction; warning colour from the third |
| `~$3.10 est` | The engine's cost estimate for the session |
| `+12k last turn` | The change in context since the previous turn ended (two readings needed) |
| `5h 23%`, `wk 41%` | Rate-limit windows, when your plan reports them; warning colour from 90% |
| bars | The last 12 turn-end readings, scaled to the largest one (two readings needed) |
| `[ compact ] [ fresh start ]` | Buttons, only at heavy or act now |

The row appears once Claude Code has reported tokens or cost, and draws nothing before that. It never wraps: as the terminal narrows, segments get shorter first, then drop from the right (the chart, the limits, the change). Context, compactions and cost stay. Colours stay neutral; the warning colour marks only the segment that needs attention.

| Level | When (defaults) |
|---|---|
| normal | below every threshold |
| heavy | context at 50% of the window, or 200k tokens on any window |
| act now | context at 80%, or the 3rd compaction |

## The two actions

Each is a button on the row while it warns, and a subcommand. Neither sends anything: each puts text in the prompt box for you to send or edit, and leaves a draft you already typed alone.

- `compact` (`/nextc-ctx compact`): fills `/nextc-ecc:strategic-compact` when the nextc-ecc plugin is installed. Otherwise it fills a `/compact` with focus instructions (keep the task, decisions, approvals, files in flight, what was tried; drop dead ends).
- `fresh start` (`/nextc-ctx handoff`): fills `/session-handoff save` when nextc-ecc is installed, otherwise a plain request to write `.claude/handoff.md`. Then run `/clear` yourself and `/session-handoff resume`.

## Handoff at act now

When context first reaches act now (80% by default, never for the compaction count alone), the mod writes `.claude/handoff.md` in the background: one model pass over the session's own transcript, asked for no tools and for the headings `/session-handoff` reads back. One toast says when the file is written or why it was not. `/nextc-ctx handoff write` does the same on request.

- Only a reply in the handoff form is written (it starts with `# Handoff` and contains `## Next step`). An existing file you wrote is kept as `.claude/handoff.prev.md`; the mod's own earlier write is not, so a second write in a session leaves your original there. Nothing is written when `.claude`, `handoff.md` or `handoff.prev.md` is a symbolic link or leads outside the project root (a toast says so).
- The file is model text built from a conversation that holds tool and file output. It starts with a note saying so; read it before you resume from it. Add both files to `.gitignore` if the project does not commit them.
- The pass re-reads the whole conversation, billed like one more turn at that size. Above 400,000 tokens it is left to the button and `/nextc-ctx handoff write`.
- If you kept working after the file was written, `fresh start` writes it again before offering `/clear`; pressing it while that write is running offers nothing until it is done.
- `auto_handoff` turns the automatic pass off.

## Command

`/nextc-ctx` runs at once, even while Claude is working.

| Command | What it does |
|---|---|
| `/nextc-ctx` | The row as text, the level and why, the thresholds, whether the row is on, and one line of advice |
| `/nextc-ctx on` / `off` | Show or hide the row for this session (`on` also overrides `row: false`) |
| `/nextc-ctx compact` | Fill the prompt box with a focused compact |
| `/nextc-ctx handoff` | Fill the prompt box with a handoff request, or `/clear` once the file is current |
| `/nextc-ctx handoff write` | Write `.claude/handoff.md` now |

## Options

| Option | Default | Effect |
|---|---|---|
| `row` | `true` | The context row. `/nextc-ctx off` hides it for one session |
| `heavy_percent` | `50` | Heavy from this share of the window (1 to 100) |
| `act_percent` | `80` | Act now from this share of the window (1 to 100) |
| `heavy_tokens` | `200000` | Also heavy from this many tokens on any window; `0` turns it off |
| `auto_handoff` | `true` | Write the handoff when context reaches act now |

## What it reads and writes

| Access | What |
|---|---|
| Reads | The engine's context, cost and rate-limit figures; the project root and the link state of `.claude` and the two handoff files; `.claude/handoff.md` (only to keep it as `.prev.md`) |
| Writes | `.claude/handoff.md` and `.claude/handoff.prev.md` under the session's project root (not a folder a shell `cd` moved to), only when the handoff is written |
| Prompt box | Reads the draft; fills it only when it is empty. Never submits |
| Model | One pass over the session's own transcript at act now or on `/nextc-ctx handoff write` |
| State | Session state only; nothing is stored between sessions |

## Install

```
claude plugin install nextc-context@nextc-claude
```

It needs Claude Code 2.1.323 or later and has no dependency on another plugin. This mod replaces part of the old `nextc-hud` plugin. If that plugin is installed (`claude plugin list` shows it), uninstall it first with `claude plugin uninstall nextc-hud@nextc-claude`: it draws a context row of its own, and the two would show the context twice.

## Known limits

- The row's look, the glyph width of the four icons and the bar characters in your terminal font, and pane or band placement cannot be checked by the automated tests; they check the trees the hooks return, not how they look on screen.
- Team and Enterprise logins, or managed settings, hide `session.compact` from user-installed mods. There compactions are counted from the token drop instead; once one compaction event has been seen in a session, drops alone are never counted. A `/rewind` that removes a large part of the conversation before the first compaction can be counted as one there.
- `ctx %` measures against the model's full window. With `CLAUDE_CODE_AUTO_COMPACT_WINDOW` or `/autocompact` set lower, compaction comes before the percentage says so; set `act_percent` (or `heavy_tokens`) to match.
- The "last turn" change and the chart read the context at each turn end, so they show nothing until two turns have ended, and a turn that reports no size is skipped.
- An administrator setting `allowManagedModsOnly`, `allowManagedHooksOnly` or `disableAllHooks` stops every user-installed mod.

## Status line recipe

The row covers the same figures. If you prefer the built-in status line, or want both, save this as `~/.claude/statusline.sh` (needs `jq`) and make it executable:

```bash
#!/bin/bash
# Context %, session cost and 5-hour rate-limit use, from the JSON Claude Code sends on stdin.
input=$(cat)
model=$(echo "$input" | jq -r '.model.display_name')
ctx=$(echo "$input" | jq -r '.context_window.used_percentage // 0' | cut -d. -f1)
cost=$(echo "$input" | jq -r '.cost.total_cost_usd // 0')
rl=$(echo "$input" | jq -r '.rate_limits.five_hour.used_percentage // empty' | cut -d. -f1)
line=$(printf '%s · ctx %s%% · $%.2f' "$model" "$ctx" "$cost")
[ -n "$rl" ] && line="$line · 5h $rl%"
echo "$line"
```

```json
{ "statusLine": { "type": "command", "command": "~/.claude/statusline.sh" } }
```

`rate_limits` is present only on claude.ai Pro, Max and Ultra plans, or behind a gateway with a spend limit, and only after the first response. See https://code.claude.com/docs/en/statusline for every field.

## Licence

MIT, except `hooks/lib/weather.ts`, which is adapted from Anthropic's Token Weather mod under the Apache License 2.0. See `NOTICE.md` and `LICENSE-APACHE-2.0.txt`.

## Development

The mod is TypeScript (`hooks/register.tsx`); the engine loads it with no build step. `claude plugin test ./nextc-context` runs the tests in `tests/`. The files in `hooks/kit/` are copies shared with other mods in this repository and must stay byte-identical to them; `tests/mod-kit.test.mjs` at the repository root checks that.
