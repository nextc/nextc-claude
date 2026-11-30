# nextc-runs

Long-running work in one place: an autopilot run monitor, the project runs that the build, explore, ASO and kickoff skills record, a card under build commands, and one notice when something long finishes. It is a Claude Code mod (needs Claude Code 2.1.323 or later, the first build with one band row per plugin) and works alone: no other plugin is required, though without `nextc-core`, `/flutter-build` and the other skills there is nothing to show.

It is quiet. A pane opens only when you run its command, the band row appears only while a run is live or just ended, and nothing is drawn where no surface exists (`claude -p`, the SDK).

## What it shows

**Band row** above the prompt, only while something is live:

- a project run (build, explore, idea-explore, ASO, kickoff) that is running, quiet, or ended in the last 3 minutes: `build ios · uploading? quiet 3m · 1.4.0+52`. Two or more share one segment, `2 runs live · /nextc-runs`.
- an autopilot run you are watching. In a pane it is one more segment of the same row; when there is no room for a pane it gets its own row with Stop and Close.

A run turns `stale` and takes the warning colour when it stays quiet past a generous limit (20 minutes for a build, 30 for ASO and kickoff, 45 for an explore stage). A run left `in progress` for 6 hours counts as cut off and leaves the row.

**Build card**, one dim line under a build command (`fastlane <lane>`, `flutter build <target>`, `gradlew` assemble or bundle tasks, `xcodebuild`, a Unity `-batchmode` command): the build title and step from `docs/buildlog.md`, how long the command has run, and how it ended. A build started in the background says `started in the background` until the buildlog records an outcome.

**Done notice**, a toast and a short chime (macOS only), once, when:

- a main-loop turn of at least `done_after_seconds` ends with an answer;
- a project run that was running at the last scan has an outcome;
- a stretch of agent work of at least that long ends (it starts at the first agent spawned while none was tracked, and ends at a turn end after which no agent is running, pending or waiting; agents the roster does not list are not counted);
- a watched autopilot run ends.

Two events within 4 seconds give one notice. The only other toast is `stale`, once per watched autopilot run.

## Commands

| Command | What it does |
|---|---|
| `/nextc-autopilot-watch` | Watches the most recently updated autopilot run that has a lock file or a `status.json` written in the last 2 minutes |
| `/nextc-autopilot-watch <run-id>` | Watches that run |
| `/nextc-autopilot-watch list` | Lists the 10 most recent runs: id, state, cost, age |
| `/nextc-autopilot-watch off` | Closes the monitor and stops its timer |
| `/nextc-runs` | Lists the project runs found in this folder |
| `/nextc-runs watch [build\|explore\|idea\|aso\|kickoff]` | Opens a read-only pane for the newest live run of that kind (any kind when omitted); Collapse and Expand shrink it to one line |
| `/nextc-runs off` | Closes the project run pane |

Both commands answer at once, even while Claude works, and answer in plain text where nothing can draw.

The autopilot pane shows the run's state, step and progress, live worker, decider calls (warning at 80% of the cap), estimated cost against the budget (warning under 15% left), minutes since the last ledger entry (warning from 10), the last error and when `status.json` was last written. Stop asks for confirmation first.

## Options

Set them in `/config` or under `pluginConfigs` in `~/.claude/settings.json`.

| Option | Default | What it does |
|---|---|---|
| `done_notice` | `toast+sound` | `toast+sound`, `toast`, `sound` or `off`: what the done notice does. |
| `done_after_seconds` | `60` | How long a turn or a stretch of agent work must take to count as long. From 10 to 3600; a smaller value counts as 10. |
| `build_card` | `true` | The card under build commands. Off: no card and no start stamp is taken. |

## What it reads and writes

| Access | Path |
|---|---|
| Lists | `~/.claude/autopilot/` and each run folder in it; `build/logs/` and `Builds/logs/` (only while a build is in progress); `docs/idea-explorations/` |
| Reads | `~/.claude/autopilot/<run-id>/status.json`, `result.json`, `approved.json`; in the project: `docs/buildlog.md`, `docs/explore/state.json`, `docs/explore/evidence/_index.json`, `docs/idea-explorations/<slug>/state.json` and `evidence/_index.json`, `aso/.pipeline-state.json`, `.kickoff/state.json` |
| Checks for | `~/.claude/autopilot/<run-id>/lock` and `STOP`; `.git` in the session folder and up to 12 parents (to find the git root) |
| Writes | `~/.claude/autopilot/<run-id>/STOP`, empty, only after you confirm Stop, only into an existing run folder that holds a `lock` |
| Plays | `sounds/done.wav`, a file the mod ships, through Claude Code's `$.audio.play` |
| Environment | `HOME`, or `USERPROFILE` when `HOME` is unset |

It never calls a model, never fills or submits the prompt, and keeps nothing on disk: its state lives in the session. A run id must match `^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$` before it is joined to a path, an idea-explore folder name must match the same pattern, a file over 2 MB is skipped, and text from run files has control characters removed before it is drawn. Errors go to the debug log only (`claude --debug`).

The project files are checked every 15 seconds while a run is live and every 60 seconds otherwise, only while the band is expanded or a project run pane is open: a handful of `stat` calls and at most three one-level listings, never a recursive walk. A file is read again only when its modification time or size changed. The autopilot files are read every 5 seconds while a watched run is visible, and not at all once it has ended.

## Install

For one session, from the repository root:

```bash
claude --plugin-dir ./nextc-runs
```

From the marketplace:

```bash
claude plugin marketplace add nextc/nextc-claude
claude plugin install nextc-runs@nextc-claude
```

This mod replaces part of the old `nextc-hud` plugin. If that plugin is installed (`claude plugin list` shows it), uninstall it first with `claude plugin uninstall nextc-hud@nextc-claude`: both would draw the same rows and send the same notices. Its options are not carried over; this mod starts from the defaults above.

## Known limits

- The chime plays on macOS only; other systems get the toast.
- A pane needs room: below about 110 columns `/nextc-autopilot-watch` falls back to a band row and `/nextc-runs watch` answers with the run as text.
- A run's liveness is how recently its file was written, not a process check. A run that goes quiet is marked `stale`, not dead.
- Agents that run as unlisted workflow agents are not counted in a stretch of agent work.
- The panes, the row and the chime have been checked by the test harness only, not on a real screen.
- On Team and Enterprise logins Claude Code may keep user-installed mods off some events; the matching feature is then simply absent.
