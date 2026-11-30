# nextc-critical

A Claude Code mod for one job: after a turn that changed code, find the files that hold critical logic (authentication, access rules, payments, user data, secrets, concurrency, schema) and make sure a `critical-reviewer` agent has looked at them.

## What it shows

One dim row above the prompt, only while it has something to say:

| Row | When |
|---|---|
| `2 critical files not reviewed` (warning colour) and a `[ Review ]` button | Critical files were edited and no finished `critical-reviewer` pass covers them |
| `critical review running (<model>) · 5 files` | A `critical-reviewer` agent is running; the model is the one it was resolved to, so a fallback is visible |

Nothing is drawn while the check waits for its answer, after a review finished, or when nothing is waiting. The `[ Review ]` button puts the review request in the prompt box (never over a draft) whatever `followup` says.

## How it decides

1. **The path floor.** An edited file whose path inside the project matches `paths` is critical at once, whatever a model says, and also when `check` is off or the model call fails. The built-in list is auth, oauth, login, signin, signup, session, password, permission, rbac, role, rls, policy, payment, billing, purchase, subscription, entitlement, checkout, wallet, secret, crypto, encryption, migration, schema, access/refresh/api/jwt/id tokens and `.sql`. A word must stand alone, so `authoring.md` and `design_tokens.dart` do not match while `AuthProvider.tsx` and `refresh_token.dart` do. Test files are left out.
2. **The check.** After an answer, if the turn changed code (not prose, images, lock files or tests), one model call (`haiku` by default, about 4,000 input tokens at most) reads part of each change and names the files whose logic is critical, judged by what the code does. Files it names that no finished review has covered join the waiting list. A call that fails or times out leaves the path floor's result.
3. **The request.** When files wait, one message asks Claude to run the `critical-reviewer` on them, once per set of waiting files:
   - `fill` (default): the message goes into the prompt box for you to send, only when the box is empty. A draft is never touched; the mod tries again after a later turn.
   - `send`: the mod submits the message itself, once per prompt of yours. Sending uses that grant up before the message leaves, and turns nobody typed (the one the message starts, a background reviewer reporting back) get none, so the mod cannot keep a review-and-fix loop going. With no grant, or when the engine drops the message, it falls back to `fill`.
   - `off`: no message; the row still shows the count.

   No mode raises a toast.
4. **What clears the list.** Only an agent of type `critical-reviewer` that finishes with an answer. It covers every file edited before it started; a file edited while it runs stays waiting. A reviewer that is interrupted or fails covers nothing. A `code-reviewer` pass does not clear it.

## Command

`/nextc-critical` prints the state: whether the check is running, whether a review is running or the last one's model and file count, the waiting list (names with unusual characters are only counted), and, as a toast the model never sees, the check's one-line reason.

## Options

| Option | Default | What it does |
|---|---|---|
| `check` | `true` | The model call after a turn that changed code. Off: only `paths` decides. |
| `followup` | `fill` | `fill`, `send` or `off`, as above. |
| `paths` | built-in list | A case-insensitive regular expression; a file whose path inside the project matches is critical whatever the check says. An invalid expression falls back to the built-in list. |
| `model` | `haiku` | The model alias or id the check uses. |

## What it reads and writes

| | |
|---|---|
| Model | One call per turn that changed code, through the session's own API client, with paths and parts of the changed code (at most 12 files, 1,200 characters each, 12,000 in all) |
| Prompt box | Reads the draft and fills it only when empty. Submits one message only in `send` mode, once per prompt of yours |
| Files | None read or written. Edited paths and snippets are kept in session state only and reset on `/clear` and on a resume |
| Network, processes | None of its own |

Where nothing can draw (`claude -p`, an autopilot run) nothing is checked, sent or filled. It never denies, rewrites or approves a tool call, an agent or a turn.

## Install

For one session, from the repository root:

```bash
claude --plugin-dir ./nextc-critical
```

From the marketplace:

```bash
claude plugin marketplace add nextc/nextc-claude
claude plugin install nextc-critical@nextc-claude
```

It depends on no other plugin. The `critical-reviewer` agent comes from `nextc-ecc`; without it the row still shows what waits, but the request has nothing to run.

This mod replaces part of the old `nextc-hud` plugin. If that plugin is installed, uninstall it first with `claude plugin uninstall nextc-hud@nextc-claude`: it carried the same check, and both would run it, call a model twice and ask twice. Its options are not carried over; the follow-up now defaults to `fill`.

**Minimum Claude Code: 2.1.323** (`engines` in `plugin.json`), the first build with one band row per mod.

## Known limits

- The model sees part of each change, not the whole file or its callers, so it can miss critical logic that only shows in context and can flag something harmless.
- The file contents are untrusted input to that call. The mod accepts only paths it sent, quotes only names made of ordinary path characters in the request, and never puts the model's reason in a message or in the command's text (the person sees it as a toast); a file could still persuade the model to answer "not critical" for itself, which is what the path floor is for.
- Edits made through a shell command (`sed -i`, a formatter) are not seen: only the edit tools are.
- On a login where Claude Code keeps user mods off prompt events, the mod never sees your prompts, so `send` always falls back to `fill`.
- The row's layout has not been seen on a real screen (the tests cover the tree on a terminal and the desktop surface, not how it draws).

## Development

```bash
claude plugin validate ./nextc-critical
claude plugin test ./nextc-critical
```

`hooks/kit/` holds helpers copied byte-for-byte into several mods; a root test fails when the copies differ, so change them in every mod together.
