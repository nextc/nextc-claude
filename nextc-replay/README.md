# nextc-replay

Step through the file edits Claude made in its last turn, one diff at a time.

This mod is based on `replay-theater` from [anthropics/claude-code-playground](https://github.com/anthropics/claude-code-playground) (commit `569c5283d9a0a7ee7938df85bb32e4f48cbb8c86`, folder `claude-code/mods/`), under the Apache License 2.0. The upstream authors wrote the original; this is a modified copy and not an official Anthropic product. What changed is in [NOTICE.md](NOTICE.md); the licence text is in [LICENSE](LICENSE).

## What it shows

- `/nextc-replay` opens a pane with one edit at a time: the file, the tool (`Edit`, `MultiEdit` or `Write`), the added and removed line counts and up to 12 diff lines. Prev, Next and Close buttons (hotkeys `p`, `n`, `c`) move through the steps.
- Where the surface has no room for a pane, the same view draws in the band above the prompt.
- Optionally, a one-line hint with a Replay button (hotkey `r`) shows from the end of a turn that edited files until the next turn starts.

Nothing is drawn between turns otherwise. Colour is neutral; green and red appear only on added and removed diff lines.

## Command and option

| | |
|---|---|
| `/nextc-replay` | Opens the replay of the last main-loop turn that edited files. Says so when there is nothing to replay. |
| option `hint` (default off) | Show the hint row after a turn with edits. `/nextc-replay` works either way. |

## What it reads and writes

- It reads a file before `Write` replaces it, to show the diff against the old text. That is the only read of your files, and it happens before the write.
- It writes nothing to disk. The recorded steps live in the session's `$.state` (at most 200 steps, at most 12 drawn lines each plus the counts) and survive a reload; `/clear` and a resume empty them.
- A refused or failed edit is not recorded.

## Install

```
claude plugin marketplace add nextc/nextc-claude
claude plugin install nextc-replay@nextc-claude
```

This mod is one of seven that replace the old `nextc-hud` plugin. If that plugin is installed, uninstall it first with `claude plugin uninstall nextc-hud@nextc-claude`: an installed copy would double the rows of the new mods.

## Known limits

- Edits a subagent makes during a turn are part of that turn's replay, as upstream does.
- A turn's replay holds its first 200 edits. Lines longer than 200 characters are cut, and control characters are replaced by spaces.
- The pane takes the keyboard 200 ms after the command runs, so the band's button gives up the keys first. How that feels, the hotkeys and the colours can only be judged on a screen.
- Large edits (over 400 lines on either side) are shown as all removed, then all added, without context lines.
