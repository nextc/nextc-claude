# nextc-turn

Under each answer, a few dim lines about the turn that just ended. It draws no band row, sends nothing and asks nothing.

## What it shows

- **Proof line.** Whether the code was checked after the last edit: `not checked · 2 code files changed, no check ran after the last edit`, `checked · flutter analyze ✓ · flutter test ✓`, or `check failed · npm typecheck ✗`. It is built from the commands that actually ran (analyzers, type checks, test runners and the validators of this marketplace), never from the answer's own claims. A check whose result was hidden (piped, chained with `;`, run in the background) is not counted as passing, and the line says so. A turn that touched no code gets no line. Prose, images and lock files are not code.
- **Used line.** `used · skills: flutter-l10n-translate · agents: code-reviewer ×2 (sonnet)`: the skills and subagents the turn used, names only. A turn that used neither gets no line.
- **Lesson offer.** When your prompt reads like a correction ("no, ...", "you should ...", "don't ..."), one line under that turn's answer names `/nextc-lesson`.

Lines appear in this order: proof, used, lesson. Another plugin's text under the answer is kept above them. The lines are also computed where nothing draws (`claude -p`).

## Command

`/nextc-lesson [off]` puts a request to record your last correction as a lesson into the prompt box. It uses the `learn-eval` skill when one is installed, otherwise a plain request. Nothing is sent: you edit it or press Enter. The offer lasts three turns; `/nextc-lesson off` dismisses it. A prompt that looks like it holds a credential is never kept: the words password, secret, token and API key; the prefixes of OpenAI, Stripe, Slack, GitHub, Google and AWS keys; `Bearer` tokens; a user and password inside a URL; and any unbroken run of 24 or more letters, digits, `+`, `/`, `-` or `_`, which also holds back a correction that quotes a very long path.

## Options

| Option | Default | Effect |
|---|---|---|
| `used_line` | on | The used line. |
| `proof_line` | on | The proof line. Off also stops the tracking. |
| `lesson_offer` | on | Notice corrections and offer `/nextc-lesson`. |
| `verify_commands` | empty | A regular expression for this project's own check commands (for example `validate\.js`), counted as a check besides the built-in list. |

## Reads and writes

It reads nothing from disk and writes no file. Its state (what the turn used, the edits and checks since the last check, a pending correction) lives in the session and is cleared by `/clear` and on resume. It makes no model call and has no timer.

## Install

```
claude plugin install nextc-turn@nextc-claude
```

This mod replaces part of the old `nextc-hud` plugin. If that plugin is installed (`claude plugin list` shows it), uninstall it first with `claude plugin uninstall nextc-hud@nextc-claude`: both would draw the same lines twice.

## Known limits

- The proof line is display only. `nextc-ecc`'s proof gate is what asks for proof; this mod keeps the same list of check and edit patterns by copy, and a test in this repository fails when the two drift.
- Edits made by a shell command are noticed only for the common forms (`sed -i`, formatters and fixers that write, `git checkout`, `git stash pop`, and similar).
- A check run inside a subagent counts, since the proof is about the session's code as a whole.
- Whether a host without a screen shows the lines depends on how that host prints a turn's text.
