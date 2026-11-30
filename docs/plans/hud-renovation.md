# Plan: split nextc-hud into seven small mods

Written 2026-11-30 against Claude Code 2.1.330 and repo version 1.11.4. Line numbers cite the tree at commit `9985963`. "hud" below means `nextc-hud/hooks/`. API facts cite the plugin-authoring skill bundled with that build: `reference.md` and `types/claude-code.d.ts` (laid in a temporary folder when the skill loads; loading the skill lays them again). Nothing in this plan has been run: every command is for the executor.

## Decisions (the user, 2026-11-30)

These override the defaults below and anything in the design or steps that disagrees:

- **1:** tombstone for one release, as the default says.
- **6, names:** the mod names stay as listed, but every command is prefixed `nextc-`: `/nextc-ctx`, `/nextc-crew`, `/nextc-runs`, `/nextc-autopilot-watch`, `/nextc-board`, `/nextc-critical`, `/nextc-lesson`, `/nextc-replay`. Read every bare command name below (`/ctx`, `/crew`, `/runs`, `/autopilot-watch`, `/board`, `/critical`, `/lesson`, `/replay`) as its prefixed form. The tombstone keeps `/hud` (its job is to answer the old name) and drops `/autopilot-watch`.
- **7, replay hint:** option `hint` defaults to **false**; `/nextc-replay` works either way.
- **9, board:** files only, as the default says.
- **2, 3, 4, 5, 8, 10, 11:** the defaults stand.

## As built in step 1 (overrides D5 and the step texts)

- The engine refuses a hooks module that passes `$` to a function it cannot follow (a const bound to a call result, or a function passed as an argument). So `makeDebug(plugin)` is `logDebug($, plugin, where, err)` in `kit/base.ts`, and each mod declares its own top-level `function debug($, where, err) { logDebug($, '<mod>', where, err) }` in `register.tsx`. `makePressAction(debug, fallbackText)` is `pressAction($, action, plugin, fallbackText)` in `kit/prompt.ts` (which imports `./base`). The exit criterion "debug prefix from `makeDebug('<mod>')`" reads "from `logDebug` with the mod's name".
- Tests cannot call kit code that touches `$` directly (the engine scans only the plugin's own hooks module). `nextc-critical` and `nextc-runs` stubs therefore hook `session.end` and answer a session id starting `kit:`, reporting under `kit-result` on the debug log. Steps 4 and 6 replace those stubs and must rework their `tests/kit.test.ts` to reach the kit through the mod's real hooks.
- `kit/edits.ts` holds only the five D5 names; `codeChanges` and `isCriticalPath` are step 6's. `gitRootOf` has no stat cache. Type changes: context `ContextPrefs` (no `HudPrefs`), `Coach` without `agents`, `toasted` renamed `crossed`; runs `RunView` without `sessions`; critical `Review` and turn `Proof` without `isNudged`.
- `nextc-replay` has no `types/` or `tsconfig.json` yet and no `types` field in its manifest; step 8 adds them with `NOTICE.md`.
- `tsc` is not on PATH: type checking is what `claude plugin validate` and `claude plugin test` do on load.

## Open questions (answered above)

Each has a default the executor takes when nobody answers.

1. **Old plugin: tombstone or removal?** An installed plugin runs the copy made at install until it is updated (`reference.md:125`), so a user who installs the new mods beside the old `nextc-hud` gets doubled rows, two Haiku calls and two follow-ups. What `claude plugin update` does for an entry removed from the marketplace is unverified. **Default: keep `nextc-hud` for one release as a tombstone** (no features, one toast per session start and a `/hud` answer naming the replacements), remove it in the release after.
2. **Critical follow-up default.** Today `critical_followup: auto` follows `nextc-core`'s `ask_level`, and at `less` the mod sends a message by itself (`lib/extras.ts:220-222`). **Default: `fill`** (the request goes into an empty prompt box; nothing is sent), `send` is opt-in, `auto` and the `ask_level` read are removed.
3. **Build warning toast** (`register.tsx:532-541`) is in neither the keep nor the drop list and needs review, proof and build state from three would-be mods. **Default: drop it.**
4. **Panes that open by themselves** (`auto_watch`, `auto_agents`). **Default: remove both options; a pane opens only on its command.** Bringing it back is one opt-in option per mod (the old logic is `register.tsx:434-463` and `859-883`).
5. **Context threshold toasts** (heavy, act now, third compaction). **Default: none.** The row's warning colour, icon and buttons carry the signal; the only toast left in that mod reports the handoff file the mod wrote.
6. **Names.** Mods: `nextc-context`, `nextc-agents`, `nextc-runs`, `nextc-board`, `nextc-critical`, `nextc-turn`, `nextc-replay`. Commands: `/ctx`, `/crew`, `/runs`, `/autopilot-watch`, `/board`, `/critical`, `/lesson`, `/replay`. `/agents`, `/context` and `/review` were avoided because I believe they are built-ins (unverified, from memory; a built-in's name is refused, `claude-code.d.ts:3777`). `nextc-board` instead of `nextc-project` avoids confusion with `nextc-project-kickoff` and `nextc-product`. **Default: as listed.**
7. **Replay hint row.** Upstream shows the hint after every turn that edited files. In a coding session that is a second row between most turns. **Default: shown from the end of such a turn until the next turn starts; option `hint` (default on).** Off by default is the quieter choice; `/replay` works either way.
8. **Lesson offer.** Today a `[ save lesson ]` button sits on the row for three turns. **Default: one dim line under the answer plus `/lesson`**, so `nextc-turn` needs no band row.
9. **Project board loses its session-live lines** (unreviewed files, proof state, live run step, agents working, the week's cost block). **Default: accept; the board shows only what the project's files say.** See D11 for the alternative.
10. **Licences.** `nextc-replay` as a whole Apache-2.0; `nextc-context` MIT with one Apache-2.0 file. This repo has no root `LICENSE` file (only `"license": "MIT"` in each manifest). Not legal advice. **Default: as stated; the missing root licence is left for the owner.**
11. **Version.** CLAUDE.md says patch by default. **Default: no bump in this plan; `/release` decides.**

## Goal and scope

Replace the one `nextc-hud` mod (one crowded row, a `/hud` command with 16 subcommands, 30 options) with seven mods that each do one job, stay silent unless they have something to say, and work alone. Merge token-weather into the context mod and add replay-theater as its own mod, both from `anthropics/claude-code-playground` (Apache-2.0).

Out of scope: `/hud usage`, `/hud advise`, `/hud costs` and the session-history store (dropped by decision); blast-radius; any change to how `nextc-ecc`'s proof gate works; a version bump, commit, push or release; a root `LICENSE` file.

## Design

### D1. The mods

All seven: `engines` `claude-code >=2.1.323` (the first build with one band row per plugin, `nextc-hud/README.md:325`), the marketplace's current version (1.11.4 today), no dependency on any other plugin, no `$.store`, no `$.ui.status`.

| Mod | Job in one sentence | Moves in from hud | Commands | Options (default) | Band row |
|---|---|---|---|---|---|
| `nextc-context` | The context window at a glance, with prepared Compact and Fresh start actions and a handoff file written at act now. | `lib/coach.ts`; `lib/row.ts:93-133` (coach, action and rate-limit items); `register.tsx` atoms `coach`, `prefs`, `handoffPrep` (173-174, 188), `toastDue` (374-389, handoff trigger only), handoff writer (563-609), `prepareCompact` (925-934), `prepareHandoff` (948-963), status text (976-1022), hooks `session.start` seed (1168-1178), `session.measure` (1183-1200), `session.compact` (1204-1215), band coach part (1663-1691). New: `lib/weather.ts` from token-weather. | `/ctx [on \| off \| compact \| handoff [write]]` | `row` (true), `heavy_percent` (50), `act_percent` (80), `heavy_tokens` (200000), `auto_handoff` (true) | Always, once a reading exists |
| `nextc-agents` | Who is working on what: a pane on request, one summary row while agents exist. | `lib/crew.ts`; `register.tsx` atom `crew` (179), crew functions (828-911) without auto-open and without the done notice, pane (1449-1485), `tool.call` agent notes (1489-1497, 1510), `agent.spawn` (1544-1551), `turn.complete` refresh (1569). | `/crew [off]` | none | While an agent is running, waiting or idle and the pane is not open |
| `nextc-runs` | Long-running work: an autopilot run, the project runs the build, explore, ASO and kickoff skills record, a line under build commands, one notice when something long finishes. | `monitor.ts`, `projects.ts`, `lib/runs.ts`, `lib/format.ts`, `lib/sources.ts`, `lib/row.ts:141-150`, `lib/extras.ts:235-326`; `register.tsx` atoms `watch`, `view`, `confirmStop`, `alerted`, `projects`, `autoWatch`, `buildCalls` (168-170, 172, 175, 178, 181); autopilot (254-360, 1291-1318, 1329-1383, 1693-1722), scanner (391-480), `notifyDone` (485-498), build card (502-517, 1243-1263, 1498-1507), run pane (1620-1661), `/hud runs\|watch` (1077-1101); `sounds/done.wav`. | `/autopilot-watch [run-id \| list \| off]` (unchanged), `/runs [watch [kind] \| off]` | `done_notice` (`toast+sound`; or `toast`, `sound`, `off`), `done_after_seconds` (60), `build_card` (true) | While a project run is live or its outcome is under 3 minutes old, or an autopilot run is watched |
| `nextc-board` | Where the project stands, read from its own files, and a `#` typeahead of open tasks. | `lib/project.ts` (without the activity block and `Live`), `lib/extras.ts:328-357`; `register.tsx` atoms `facts`, `projectUi` (185-186), `openTasks` (707-719), `readText` (725-745), `scanFacts` (758-792), `projectCommand` (804-824), autocomplete (1279-1289), pane (1385-1447). | `/board [tasks \| quality \| off]` | `task_typeahead` (true) | None |
| `nextc-critical` | After a turn that changed code, one small model call names the files with critical logic; unreviewed ones show in a row and one follow-up asks for the reviewer. | `lib/extras.ts:7-199, 224-233`; `register.tsx` atoms `review`, `turnWork` (180, 182), grant (227-230), edit notes (518-524), `afterTurnCheck` critical part (640-687), `prompt.submit` grant (1266-1268), reviewer start and end (1539-1543, 1570-1574), check trigger (1586-1592). | `/critical` | `check` (true), `followup` (`fill`; or `send`, `off`), `paths` (built-in list), `model` (haiku) | While files wait or a reviewer runs |
| `nextc-turn` | Under each answer: what the turn used, whether the code was checked after the last edit, and an offer to save a correction as a lesson. | `lib/used.ts`; `lib/proof.ts:8-149, 188-211` (tracker, line, correction detector); `register.tsx` atoms `used`, `proof`, `lesson` (171, 184, 187), `prepareLesson` (939-946), proof notes (526, 1515-1528), used hooks (1556-1559, 1727-1750), line composition (1576-1578, 1585, 1603-1615). | `/lesson [off]` | `used_line` (true), `proof_line` (true), `lesson_offer` (true), `verify_commands` (none) | None |
| `nextc-replay` | Step through the last turn's file edits one diff at a time. | Nothing from hud. Upstream `replay-theater` (D8). | `/replay` | `hint` (true) | The hint between turns; the replay itself when no pane fits |

Totals: 8 commands (from 2 commands and 16 subcommands), 18 options with at most 5 per mod (from 30).

Why these merges:

- **Handoff writer joins the context mod.** The act-now crossing triggers it (`register.tsx:382-385`), and the Fresh start button reads its state (`948-957`). Apart, the threshold options would exist twice.
- **Proof line, used line and lesson offer share `nextc-turn`.** One `turn.complete` hook composes the lines (`register.tsx:1603-1615`); split across plugins their order could not be verified locally. All three are display-only and cost no tokens. The critical check, which calls a model and can send a message, stays apart so it can be removed without losing them.
- **All done notices live in `nextc-runs`.** The three triggers (`register.tsx:443, 880, 1593`) share one 4-second de-dupe (`489`) and one chime. A plugin's toast replaces only its own (`reference.md:216`), so two owners would mean two toasts and two chimes for one event.
- **The `#` typeahead joins the board.** Both read `docs/tasks.md` with the same checkbox format (`lib/extras.ts:332`, `lib/project.ts:24-25`).

### D2. Features with no explicit decision

| Feature | Where | Decision |
|---|---|---|
| Build warning toast, `upload_warning` | `register.tsx:532-541` | Dropped (open question 3) |
| `/hud status`, `/hud coach`, `coach on\|off` | `register.tsx:984-1022, 1046-1052` | Bare `/ctx` prints the status and one advice line; the session toast switch goes with the toasts |
| `coach_toasts`, `toasts_when_hidden` | `register.tsx:386-388` | Dropped with the threshold toasts |
| Live run named in the compact focus | `register.tsx:931-932`, `lib/coach.ts:155-166` | Dropped; the keep list already names in-flight work (`lib/coach.ts:161`). `compactFocus()` takes no argument |
| Agent count on the context row | `lib/row.ts:134-137` | Becomes the `nextc-agents` row |
| Proof segment on the row, `/hud proof`, `proof_followup` | `lib/proof.ts:151-186`, `register.tsx:663-668` | Dropped: the proof line is display only and the gate asks |
| `review_reminder` toast | `register.tsx:686` | Dropped; the row is the reminder |
| `checking the changes` and `critical review done` segments | `lib/extras.ts:99-101, 105-107` | Not drawn: the first would flash a row after every turn that changed code. `/critical` still says both |
| `act_compactions`, `auto_handoff_max_tokens` | `lib/coach.ts:17-22`, `register.tsx:1131` | Constants (3 and 400,000), no option |
| `done_toasts` + `done_sound` | `register.tsx:491-494` | One choice, `done_notice` |
| Autopilot decider and budget toasts, `autopilot_toasts` | `register.tsx:201-206, 269` | Dropped; the pane and row already mark both in the warning colour |
| Tally, session records, usage, advice, roster parsing | `lib/proof.ts:213-390`, `lib/extras.ts:359-401`, `register.tsx:557-560, 689-704, 747-754` | Deleted with the store |
| Status line recipe | `nextc-hud/README.md:414-435` | Moves to the `nextc-context` README |

### D3. Quiet by default

Every toast, pane open, prompt fill, prompt submit, model call and file write in `register.tsx`, and what becomes of it:

| Site | Today | After |
|---|---|---|
| 269 | Autopilot toasts: stale, decider 80%, budget 15%, ended | `stale` only, once per run; `ended` goes through the done notice |
| 323, 327, 332, 337 | Answers to the Stop button | Kept (a reply to a press) |
| 388 | Threshold toasts | Dropped |
| 452, 869 | Run pane and agents pane open by themselves | Dropped |
| 352, 816, 834, 1092 | Panes opened by a command | Kept; the only way a pane opens |
| 491, 494 | Done toast and chime | Kept, one owner, `done_notice` |
| 540 | Build warning | Dropped |
| 581, 600 | Handoff written or failed | Kept: it reports a background model pass and a file write |
| 953, 969, 972 | Replies to a button press | Kept, reworded without `/hud` |
| 676 | Follow-up submitted | Only with `followup: send` |
| 684 | Follow-up filled | The default; only into an empty prompt box, once per set of waiting files |
| 686 | Leftover follow-up toasts | Dropped |
| 584, 648 | Handoff fork; critical check | Kept (`auto_handoff`, `check`) |
| 331, 595-596 | STOP file; handoff files | Kept |
| 615 | `settings.read` for `ask_level` | Dropped |
| 703, 749, 1076 | `$.store` session history | Dropped |

Band rows. The band is one row per plugin, and another mod's answer never blanks a row (`reference.md:202`, `claude-code.d.ts:13534-13548`). A hook with nothing to say returns `next(e)` and draws no row.

| Mod | Row shown | Typical content |
|---|---|---|
| `nextc-context` | Always once the engine has reported tokens or cost; `/ctx off` hides it for the session | `<icon> ctx 23% (46k of 200k) · ~$3.10 est · +12k last turn · 5h 23% · wk 41% · <chart>` |
| `nextc-agents` | An agent is running, pending, waiting or idle, and the agents pane is not open | `agents: 2 running, 1 idle · tasks 1/3 done · /crew` |
| `nextc-runs` | A project run is live or just ended; an autopilot run is watched | `build 1.4.0+52 uploading? quiet 3m`, or the autopilot row with Stop |
| `nextc-critical` | Files waiting for a review, or a reviewer running | `2 critical files not reviewed` (warning colour) |
| `nextc-replay` | Between the end of a turn that edited files and the start of the next | `Replay: 5 edits [ Replay ]` |
| `nextc-board`, `nextc-turn` | Never | |

Rows on screen, with every mod installed and default options:

- One (context) while a turn runs, and between turns that edited nothing.
- Two between turns in a coding session: context and the replay hint. With `hint` off it is one (open question 7).
- Five in the worst case: agents working, a build live, critical files waiting and edits to replay.

Today's mod draws one row, two with a run that does not fit (`lib/row.ts:152-162`). More rows in the busy cases is the cost of separate mods; each row goes away by uninstalling its mod.

Colour: dim by default, the warning colour only on the segment that needs attention, as today (`nextc-hud/README.md:46`). The upstream accent colours are removed (D8).

### D4. Cost, timers, limits

- **Target.** A tool call gains no awaited file or model work before it runs, apart from the two cases below; a band row is drawn from state already held, never from a file read.
- **Per tool call.** Five mods hook `tool.call` (agents, runs, critical, turn, replay) where one did. Each returns `next(e)` at once for tools it does not watch, has a `.catch(($, e, next) => next(e))`, and notes after the call. Two things run before the call: the build start stamp (one state write, `register.tsx:1501-1503`) and replay's read of a file about to be overwritten by `Write` (one `$.fs.read`).
- **Timers.** Context, critical, turn and replay have none. Agents: 5 s, only while its pane is open and an agent works (`register.tsx:851-857`). Runs: a scan every 60 s (15 s while a run is live) while a surface draws and the band is expanded or the run pane is open, a handful of `stat` calls and at most three one-level listings (`nextc-hud/README.md:127`); the autopilot read every 5 s only while a watched run is visible (`register.tsx:272-301`). Board: its own 60 s re-scan while its pane is open, files re-read only when changed (`register.tsx:734-739`); today that scan rode the runs scanner (`473`).
- **Model calls.** One call of about 4,000 input tokens per turn that changed code (`nextc-hud/README.md:183`); one fork at act now, not above 400,000 tokens.
- **Limits and concurrency kept as they are:** one follow-up per prompt of the person's (`register.tsx:227-230, 672-674`), one handoff write at a time (`239-240`), serialised roster refreshes (`842-848`), bounded stored lists (`lib/crew.ts:16, 97`, `lib/extras.ts:50, 255`, `lib/proof.ts:13-14`).
- **Headless.** Each mod keeps its own `canDraw` gate: nothing is read, checked, sent or timed where no surface draws (`register.tsx:259-261, 487, 642, 1168, 1186`). The lines under an answer are still computed (`nextc-hud/README.md:398`).
- **Each mod resets its own state** on `session.end` with reason `clear` or `resume` (`register.tsx:1224-1233`) and re-arms its own timers on `session.start` after a reload (`1159-1166`).

### D5. Shared code and the drift test

Plugins cannot share modules, so helpers used by two or more mods are copied byte-identically into `hooks/kit/` of each mod that uses them. A kit file names no mod.

| Kit file | Exports (source) | context | agents | runs | board | critical | turn |
|---|---|---|---|---|---|---|---|
| `base.ts` | `makeDebug(plugin)` (`monitor.ts:21-25`), `canDraw($)` (`register.tsx:259-261`), `clean(raw, max)` (`lib/crew.ts:25-30`), `truncate(text, width)` (`lib/format.ts:29-32`) | x | x | x | x | x | x |
| `prompt.ts` | `Prepared`, `fillPrompt($, text, done)` (`register.tsx:913-923`), `makePressAction(debug, fallbackText)` (`965-974`), `findCommand(names, wanted)` (`lib/coach.ts:173-175`) | x | | | x | x | x |
| `row.ts` | `Item`, `Part`, `FittedRow`, `fitRow(items, width)`, `rowText(row)` (`lib/row.ts:7-91`) | x | x | x | | x | |
| `edits.ts` | `isEditTool`, `projectPath`, `TEST_PATH`, `NOT_CODE`, `isProse` (`lib/extras.ts:28-38, 159-160`) | | | | | x | x |
| `gitroot.ts` | `gitRootOf($, cwd)` (`projects.ts:30, 40-47, 74-89`) | | | x | x | | |

`nextc-replay` takes none: it keeps upstream's own helpers so its change note stays short.

New root test `tests/mod-kit.test.mjs` (the pattern of `tests/proof-gate.test.mjs:49-61`):

1. Every `nextc-*/hooks/kit/<name>.ts` is byte-identical to every other copy of that name, and each name has at least two copies.
2. No kit file contains the name of one of the seven mods or of `nextc-hud`.
3. No file under `nextc-*/hooks` or `nextc-*/tests` imports from another plugin's folder.
4. Every `plugin: '<name>'` literal under a mod's `hooks/`, `types/` and `tests/` equals the mod's folder name (catches a leftover `'nextc-hud'`).

The kit's behaviour is tested once per file, in the engine's own test kit: `nextc-critical/tests/kit.test.ts` covers `base`, `prompt`, `row` and `edits`, `nextc-runs/tests/kit.test.ts` covers `gitroot`. Because the copies are identical, one copy's test stands for all.

Test harnesses (`world()` in `nextc-hud/tests/hud.test.tsx:35-108`) are copied and trimmed per mod and are not drift-guarded.

### D6. State and stored data

Session state only (`$.state`, one `PluginState` entry per mod in its own `types/index.d.ts`, split from `nextc-hud/types/index.d.ts:224-248`). Each atom keeps a `shape` tag (`register.tsx:167-168`) under the new plugin name.

| Mod | Keys |
|---|---|
| `nextc-context` | `coach` (without `agents`; `toasted` becomes `crossed`), `prefs` (`isHidden`, `isShown`), `readings` (last 12 turn-end readings), `handoff` (`state`, `atTurn`), `turns` (a counter that replaces `tally.turns`, `register.tsx:597, 952`) |
| `nextc-agents` | `crew` (without `wasBusy`) |
| `nextc-runs` | `watch`, `view`, `confirmStop`, `alerted`, `projects`, `seen` (`activeIds`, `isCollapsed`; replaces `autoWatch`), `buildCalls`, `agentWork` (`sinceMs`) |
| `nextc-board` | `facts` (without `sessions`), `ui` |
| `nextc-critical` | `review`, `turnWork` |
| `nextc-turn` | `used`, `proof` (without `isNudged`), `lesson` (`text`, `turnsLeft`, `isAnnounced`) |
| `nextc-replay` | `replay` (steps of at most 12 drawn lines each plus counts, at most 200 steps, `index`, `isOpen`, `inBand`, `isHintOn`) |

Nothing is persisted. Files written by path stay the same two: an autopilot run's `STOP` and `.claude/handoff.md` with its `.prev.md`. Pane ids are new (`runs-autopilot`, `runs-project`, `crew`, `board`, `replay`) so they never collide with an old copy's `autopilot-watch`, `hud-run`, `hud-agents`, `hud-project` (a pane another plugin holds is refused, `claude-code.d.ts:2933`).

### D7. Cross-plugin couplings

| Coupling | Evidence | After |
|---|---|---|
| Proof gate and proof tracker share check and edit patterns by copy | `nextc-ecc/hooks/scripts/proof-gate.js:34-35`, `lib/proof.ts:16-44, 51, 91-96`, `lib/extras.ts:159`, `tests/proof-gate.test.mjs:12-13, 49-61`, `CLAUDE.md:20` | Preserved. The copy lives in `nextc-turn/hooks/lib/proof.ts`; `NOT_CODE` in `nextc-turn/hooks/kit/edits.ts`. The test paths, the hook's comment and CLAUDE.md follow |
| The mod reads the gate's ledger to stand its own proof ask down | `lib/proof.ts:80-85`, `register.tsx:622-633`, `proof-gate.js:139-143`, `nextc-ecc/hooks/README.md:14, 18` | Removed: there is no proof ask. The ledger path stays where it is; the hook's `EXTERNAL` comment and the two README sentences are rewritten |
| Stop button and `autopilot-hooks.mjs` | `register.tsx:319-331`, `nextc-core/scripts/autopilot-hooks.mjs:825, 861`, `autopilot-run.mjs:636, 661` | Preserved in `nextc-runs` with its `SECURITY` and `EXTERNAL` comments |
| Autopilot state files (`status.json`, `result.json`, `approved.json`, `lock`) | `monitor.ts:57-100`, `lib/runs.ts:91-152`, `autopilot-run.mjs:454-466` | Preserved in `nextc-runs` |
| `nextc-core`'s `ask_level` | `lib/extras.ts:205-222`, `register.tsx:613-620, 661-664`, `docs/plugins.md:72` | Removed (open question 2); the sentence at `docs/plugins.md:72` is deleted |
| Agents roster read | `register.tsx:1063-1066`, `lib/proof.ts:313-321`, `nextc-core/scripts/install-rules.mjs:22-24` | Removed with `/hud advise`; the comment at `install-rules.mjs:23` loses its second reason |
| Project run sources | `projects.ts:93-127` (`docs/buildlog.md`, `build/logs`, `Builds/logs`, `docs/explore/`, `docs/idea-explorations/`, `aso/.pipeline-state.json`, `.kickoff/state.json`) | Preserved in `nextc-runs` with their `EXTERNAL` comments |
| Build command pattern; visual-proof harness is not a check | `lib/extras.ts:237-245`; `lib/proof.ts:41-43` | Preserved in `nextc-runs`; in `nextc-turn` |
| Skills and agent found by name: `strategic-compact`, `session-handoff` and its file and headings, `learn-eval`, `critical-reviewer` | `lib/coach.ts:171-203`, `register.tsx:943`, `lib/extras.ts:74, 128` | Preserved in context, turn, critical |
| File formats: `docs/tasks.md`, `docs/qc/critical-reviews.md`, the buildlog entry | `lib/extras.ts:332`, `lib/project.ts:24-25, 66-67, 92` | Preserved in `nextc-board` |
| Text that names the old plugin | `.claude-plugin/marketplace.json:61-65`; `README.md:19, 206, 231, 247`; `docs/plugins.md:8, 17, 23, 41, 72, 178-201`; `CLAUDE.md:3, 20, 45`; `.claude/skills/release/SKILL.md:26`; `nextc-core/skills/autopilot/SKILL.md:48` | Updated in steps 9 and 10. `CHANGELOG.md`, `RELEASELOG.md` and `docs/qc/critical-reviews.md:21` are history and keep it |
| Tooling that finds plugins | Validator reads the marketplace (`validate.js:288-301`) and warns on a version mismatch (`724-726`); `bump-version.mjs:36-38` walks `nextc-*/`; `tests/plugin-refs.test.mjs:15` fails on any plugin-qualified name that does not resolve | New mods are picked up without tool changes. No doc, README or notice may write a mod name followed directly by a colon and a word |

### D8. Upstream mods and licence

Source: `https://github.com/anthropics/claude-code-playground`, commit `569c5283d9a0a7ee7938df85bb32e4f48cbb8c86`, folder `claude-code/mods/`. A copy was cloned into the session's scratch folder, so step 1 copies the three files the plan needs into the repo before any parallel work starts; if the folder is gone, step 1 clones that commit again (network).

Both upstream mods were written for 2.1.280 and need the same repairs on this build:

| Upstream | This build | Evidence |
|---|---|---|
| `e.hasSurvey`, `e.bodyColumns`, `e.maxRows` read off `e` | They are under `e.props` | `token-weather.mjs:50, 54`, `replay-theater.mjs:129, 134`; `claude-code.d.ts:13556-13591`; `register.tsx:1664-1677` |
| The replay band hook draws while a survey holds the band | It returns `next(e)` while `e.props.hasSurvey` | `replay-theater.mjs:224-235`; `register.tsx:1665` |
| State drawn from module variables | `$.state` atoms, which survive a reload | `token-weather.mjs:30`, `replay-theater.mjs:16`; `reference.md:203` |
| No `engines` | `>=2.1.323` | `claude-code.d.ts:8607-8609` |
| Accent colours (yellow, cyan, blue, magenta) | Neutral and dim; green and red stay only on a diff's added and removed lines | `token-weather.mjs:22-26`, `replay-theater.mjs:159-166` |
| "One band per session" notes in the READMEs | Outdated; one row per plugin | `reference.md:202` |

**token-weather into `nextc-context/hooks/lib/weather.ts`.** Taken: the forecast-icon idea, the history of the last 12 turn-end readings, the relative bar chart (`token-weather.mjs:16-17, 58-76, 101-106`) and the last-turn delta (`108-116`). Changed: one scale instead of two. The icon follows the row's own level so it can never disagree with the words: U+2600 below half of `heavy_percent`, U+2601 below heavy, U+2602 at heavy, U+2607 at act now (upstream's five fixed bands at 25/50/75/90 and its fifth glyph are not used). Token counts use the row's own `fmtTokens` (`lib/coach.ts:139-143`), not upstream's `short`. The forecast words are not shown; the row keeps `heavy` and `act now`. The file keeps the upstream copyright and SPDX lines and adds a line saying it was modified and how. The mod ships `LICENSE-APACHE-2.0.txt` and a `NOTICE.md` naming the file, the source commit and the changes. Upstream has no `NOTICE` file.

**replay-theater as `nextc-replay`.** `hooks/replay-theater.mjs` stays one `.mjs` file with its header. Changes, all listed in `NOTICE.md`: the repairs above; an edit is recorded after the call and only when it was not denied and did not fail (upstream records before, so a refused edit shows up, `replay-theater.mjs:196-204`, README limitation); a stored step keeps at most the 12 lines it can draw plus its counts; the hint hides when the next turn starts and has an option; the command is registered inside a `try` as hud does (`register.tsx:1136-1146`); the pane id is `replay`. The mod ships upstream's `LICENSE` text and the README says where it came from.

### D9. Migration

- **The old plugin** becomes a tombstone for one release (open question 1): same name, no options, no features. At `session.start` with a surface it raises one toast: the plugin was split, uninstall it, install the mods you want. `/hud` answers with the full old-to-new table. Its 168 tests are deleted and two replace them.
- **What an existing user sees after updating:** the old row is gone, the toast appears once per session until they run `claude plugin uninstall nextc-hud@nextc-claude`. Nothing is installed for them; they pick mods with `claude plugin install <mod>@nextc-claude`.
- **What is lost:** the session history in the old mod's store (not migrated; the file goes with the uninstall); all 30 stored options under `pluginConfigs` (not migrated; new mods start from defaults, most visibly `followup: fill` where `ask_level: less` used to send, and no pane opening by itself); `/hud usage`, `advise`, `costs`, `proof`, `status`, `coach`; the build warning; the board's live and weekly blocks.
- **Docs:** README plugin table (one row per mod), the autopilot sentence (`README.md:206`), the structure block; `docs/plugins.md` structure, the `engines` sentence (41), the `ask_level` sentence (72), the `nextc-hud` section replaced by seven short ones; `CLAUDE.md` plugin count, the proof-pattern line, the gate table row; the release skill's test line; a `CHANGELOG.md` entry under the day's date with Added (seven mods, the kit test), Changed (follow-up default, quiet defaults, proof display only), Removed (the list above), Deprecated (the tombstone).
- **Release notes** are written by `/release` into `RELEASELOG.md`; they must lead with the uninstall-and-pick instruction and the lost options.

### D10. Tests

Today: 168 tests in `nextc-hud/tests` (counted from the `test(` lines; the seven files hold 13, 16, 29, 64, 15, 16, 15).

| Old file | context | agents | runs | board | critical | turn | deleted |
|---|---|---|---|---|---|---|---|
| `crew-logic.test.ts` (13) | | 13 | | | | | |
| `extras-logic.test.ts` (16) | | | 6 | 1 | 8 | | 1 |
| `hud-logic.test.ts` (29) | 17 | | 12 | | | | |
| `hud.test.tsx` (64) | 16 | 6 | 14 | 3 | 9 | 3 | 13 |
| `logic.test.ts` (15) | | | 12 | | | 3 | |
| `mod.test.tsx` (16) | | | 13 | | | 3 | |
| `proof-project-logic.test.ts` (15) | | | | 5 | | 6 | 4 |
| **Total 168** | **33** | **19** | **57** | **9** | **17** | **15** | **18** |

The 18 deleted tests cover what was dropped: history, costs, usage and advise (7), the gate ledger (2), the ask-level default, the build warning, `coach_toasts` off, `coach off`, and the five auto-open tests (`hud.test.tsx:433, 449, 467, 625, 645`).

Of the 150 that move, these are rewritten because the behaviour changed: threshold crossings (no toast), `/hud off` and status, the two row tests with runs, the busy rule (now row visibility), agents pane opening (on `/crew`), critical reminder (row, no toast, no `checking` segment), no-grant follow-up, the explicit follow-up option, done options, the autopilot toast option, proof with no check (line only), the lesson offer, the automatic handoff limit, the board with three tabs, bars without sparklines, the track from files.

New tests: the kit tests of D5; weather icon, chart, delta and history cap (context); the agent-stretch notice and the four `done_notice` values (runs); one "a tool call passes through unchanged" test in each mod that hooks `tool.call` (after `hud.test.tsx:637`); one `/clear` reset test per mod; a replay suite (record, deny, turn end, `/replay`, Next and Prev, band fallback, hint hides on the next turn, `hint` off); two tombstone tests; `tests/mod-kit.test.mjs`; the updated parity paths in `tests/proof-gate.test.mjs`.

`claude plugin test ./<mod>` covers the pure logic of each mod and the trees its hooks return on `terminal` and `desktop` (`hud.test.tsx:134-139`), with files, clock and prompt box mocked. It does not show what a screen draws.

### D11. Alternative rejected

**A base mod the others depend on, or mods that read each other's state.** Any plugin may read another's `$.state` value (`claude-code.d.ts:4152-4153`), and a `dependencies` entry lays the owner's types (`claude-code.d.ts:86-92`). That would keep the board's live quality lines and the context row's agent count without copies. Rejected: a dependency is enabled automatically (`docs/plugins.md:34`), which undoes "install only what you want"; without it every reader carries a copied type of someone else's state, a second kind of drift; and seeding another plugin's state in a kit test is unverified. What would bring it back: the user missing the board's live lines (open question 9).

Also rejected: reading the proof gate's ledger instead of tracking checks in `nextc-turn`. It would remove the pattern copy, but the line would vanish without `nextc-ecc`, with `PROOF_GATE=off` and in autopilot runs, and it would depend on a private file format and on hook timing that cannot be checked offline.

First thing that breaks as this grows: a mod API change now touches seven manifests and hooks modules instead of one, and each further mod adds a row and a `tool.call` hop. The proof for the split is the per-mod test runs plus the on-screen check in step 12.

## Steps

Steps 2 to 8 run in parallel, one worker per folder. During them `nextc-hud/` is read-only, the kit files are read-only (a worker that needs a kit change reports it; the fix is serial, in every copy), and no root file is touched.

**Common exit criteria for steps 2 to 8** (each step's own list adds to these):

- `claude plugin validate` lists every command the mod registers under "answers its own command" (`reference.md:67`). A command listed as a gate instead has one of three causes: its hook or `.catch` reads `next`, the hook has no matcher (the skill observer in `nextc-turn`, `register.tsx:1737-1750`, is one on purpose), or the name is a built-in. Rule out the first two; if it is the third, stop and report, do not rename silently.
- Every `AbovePrompt` hook returns `next(e)` while `e.props.hasSurvey` is true (`register.tsx:1665`).
- Every atom and every test mount names the mod (`plugin: '<mod>'`; today `register.tsx:168`, `hud.test.tsx:129`, `mod.test.tsx:84, 91`), and the debug prefix comes from `makeDebug('<mod>')`.
- The mod resets its own state on `session.end` with reason `clear` or `resume`, re-arms its own timers on `session.start`, and does nothing where no surface draws unless D4 says otherwise.
- Every hook that can refuse (`tool.call`, `agent.spawn`, `prompt.submit`, `session.compact`, `ui.close`) keeps its pass-through `.catch`, and the event's result is returned unchanged.
- Each tagged comment (`SECURITY`, `EXTERNAL`, `ORDER`, `ASSUMPTION`, `MAGIC`) moves with the code it guards.
- The mapped tests of D10 exist in the mod and pass.
- `grep -rn "/hud\b\|nextc-hud" <mod>` finds nothing.
- `node --test tests/plugin-refs.test.mjs tests/mod-kit.test.mjs` passes (the mod's README and notices are scanned too).
- The mod's `README.md` says what it shows, its command, its options, what it reads and writes, how to install it, that an installed `nextc-hud` must be uninstalled first, and its known limits.

### 1. Scaffold the seven mods, the kit, its tests and the upstream copies
- Goal: Seven mod folders with uniform manifests, identical kit copies proven to load and work, a root test that fails on drift, and the upstream files inside the repo.
- Files (all new): for each of `nextc-context`, `nextc-agents`, `nextc-runs`, `nextc-board`, `nextc-critical`, `nextc-turn`: `.claude-plugin/plugin.json` (name, the marketplace's current version, description, `author` `nextc`, `license`, `keywords`, `engines`, `types`, the `userConfig` of D1), `hooks/hooks.json` (`{"modules":["./register.tsx"]}`), `hooks/register.tsx` (a typed `register` that hooks nothing and imports every kit file the mod carries), `hooks/kit/*.ts` per the D5 table, `types/index.d.ts` (the D6 keys), `tsconfig.json` (as `nextc-hud/tsconfig.json`). `nextc-critical/tests/kit.test.ts`, `nextc-runs/tests/kit.test.ts`. For `nextc-replay`: `.claude-plugin/plugin.json`, `hooks/hooks.json`, `hooks/replay-theater.mjs` and `LICENSE`, the last two copied verbatim from upstream. For `nextc-context`: `LICENSE-APACHE-2.0.txt` (the same text) and `upstream/token-weather.mjs` (verbatim; step 2 turns it into `hooks/lib/weather.ts` and deletes it). `tests/mod-kit.test.mjs`. Where `nextc-hud/.claude-plugin/types/` exists (engine-written, untracked), copy it into each new mod so `tsc` can run.
- Depends on: none
- Consumes / Produces: consumes the sources named in D5 and the upstream files of D8. Produces the kit exports with exactly the signatures in D5; `makeDebug(plugin)` returns `($, where, err) => void` and logs to the debug log only.
- Verify: `node --test tests/mod-kit.test.mjs`; `claude plugin validate ./nextc-context` and the same for `nextc-agents`, `nextc-runs`, `nextc-board`, `nextc-critical`, `nextc-turn`; `claude plugin test ./nextc-critical`; `claude plugin test ./nextc-runs`.
- Exit criteria: the kit test passes; copying one kit file with a one-character change makes it fail (checked once, then reverted); each validate run reports no error; the two kit test files call every kit export at least once and pass (`fitRow` at three widths, `fillPrompt` with an empty box, a draft and no composer, `clean` on control characters, `isProse` and `isEditTool`, `gitRootOf` with and without a `.git`); the three upstream files are byte-identical to the commit in D8.
- Cannot be verified locally: whether `claude plugin validate` needs `.claude-plugin/types/` present. Assumption: it does not (the folder is untracked and `claude plugin test ./nextc-hud` is the documented offline gate, `CLAUDE.md:45`). If `tsc` cannot run for lack of that folder, tag the type check as done by validate only. If the scratch copy is gone and the network is unavailable, the upstream copies cannot be made: step 8 and the weather part of step 2 are then blocked, the rest proceeds. The unmodified upstream module is not validated here; step 8 does that.
- Risk: low - new files only.

### 2. nextc-context
- Goal: The context row with icon, chart and delta, the two actions, and the handoff writer, with no threshold toast.
- Files (new unless noted): `nextc-context/hooks/register.tsx` (replace stub), `hooks/lib/coach.ts`, `hooks/lib/items.ts`, `hooks/lib/weather.ts`, `tests/context-logic.test.ts`, `tests/context.test.tsx`, `README.md`, `NOTICE.md`; `upstream/token-weather.mjs` (deleted).
- Depends on: 1
- Consumes / Produces: consumes kit `base`, `prompt`, `row`; the hud ranges in D1; `upstream/token-weather.mjs`. Produces `/ctx [on | off | compact | handoff [write]]`, the five options, state keys `coach`, `prefs`, `readings`, `handoff`, `turns`. `weather.ts` exports `iconFor(level, percent, thresholds): string`, `pushReading(readings, reading): Reading[]` (cap 12, drops a zero first reading once real ones arrive), `chart(readings): string`, `deltaText(readings): string | null`.
- Verify: `claude plugin validate ./nextc-context`; `claude plugin test ./nextc-context`; `tsc -p ./nextc-context` when `tsc` is on PATH.
- Exit criteria:
  - Row items in priority order: context (required), compactions (drawn only from 1), cost (required), the two buttons when the level is not normal, last-turn delta, rate limits, chart; never wider than `e.props.bodyColumns` at any width from 20 to 200.
  - No row before the first reading; `row: false` draws none until `/ctx on`.
  - Crossing heavy, act now or the third compaction raises no toast; the row turns to the warning colour and shows the buttons.
  - At the first act-now crossing with `auto_handoff` on and at most 400,000 tokens, the handoff is written once, its first line names `nextc-context`, the earlier file is kept as `.prev.md`, and one toast says so; a reply not in the handoff form writes nothing (`register.tsx:563-566`).
  - `/ctx handoff` after later turns writes the file again before offering `/clear` (`register.tsx:950-957`), using the mod's own `turns` counter.
  - A reading is added once per main-loop turn end, never for a subagent turn; `/clear` empties readings, counts and handoff state.
  - `weather.ts` starts with upstream's copyright and SPDX lines and a line saying what was changed.
- Cannot be verified locally: glyph width of the four icons and the bar characters in the user's terminal font (upstream says single-width, `token-weather.mjs:21`); the row's look. Covered by step 12.
- Risk: medium - the handoff write and a new layout; the threshold logic itself is moved unchanged.

### 3. nextc-agents
- Goal: The agents pane on `/crew` and a summary row while agents exist; nothing opens or collapses by itself.
- Files: `nextc-agents/hooks/register.tsx`, `hooks/lib/crew.ts`, `tests/crew-logic.test.ts`, `tests/agents.test.tsx`, `README.md`.
- Depends on: 1
- Consumes / Produces: consumes kit `base`, `row`; `lib/crew.ts` and the hud ranges in D1. Produces `/crew [off]`, pane id `crew`, state key `crew`.
- Verify: `claude plugin validate ./nextc-agents`; `claude plugin test ./nextc-agents`; `tsc -p ./nextc-agents` when available.
- Exit criteria:
  - The row is drawn only while the roster has a running, pending, waiting or idle agent (or an unlisted loop active in the last minute, `lib/crew.ts:13`) and the pane is not open; with none it returns `next(e)`.
  - No code path calls `$.ui.open` except `/crew`; `isBusy`, `wasBusy` and the latch (`register.tsx:864-875`) are gone; Collapse and Expand stay as buttons.
  - The 5 s timer runs only while the pane is open and an agent works, and stops on close, `/crew off` and when all are done.
  - The mod raises no toast.
- Cannot be verified locally: the pane's look and what split-pane teammates report (`nextc-hud/README.md:402-403`).
- Risk: low - logic moved, auto-open removed.

### 4. nextc-runs
- Goal: The autopilot monitor, the project run monitor, the build card and the one done notice, in one mod with one chime.
- Files: `nextc-runs/hooks/register.tsx`, `hooks/monitor.ts`, `hooks/projects.ts`, `hooks/lib/runs.ts`, `hooks/lib/format.ts`, `hooks/lib/sources.ts`, `hooks/lib/build.ts`, `hooks/lib/done.ts`, `sounds/done.wav` (copied), `tests/runs-logic.test.ts`, `tests/sources-logic.test.ts`, `tests/build-logic.test.ts`, `tests/autopilot.test.tsx`, `tests/runs.test.tsx`, `README.md`. `tests/kit.test.ts` from step 1 stays.
- Depends on: 1
- Consumes / Produces: consumes kit `base`, `row`, `gitroot`; the hud ranges in D1. Produces `/autopilot-watch [run-id | list | off]`, `/runs [watch [build|explore|idea|aso|kickoff] | off]`, pane ids `runs-autopilot` and `runs-project`, the three options, the D6 state keys.
- Verify: `claude plugin validate ./nextc-runs`; `claude plugin test ./nextc-runs`; `tsc -p ./nextc-runs` when available.
- Exit criteria:
  - `/autopilot-watch` behaves as today, including the confirm step and the rule that `STOP` is written only into an existing run folder that holds `lock` (`register.tsx:310-339`).
  - Toasts: `stale` once per watched run; decider and budget conditions raise none; a watched run ending goes through the done notice.
  - Done notice: a main-loop turn of at least `done_after_seconds` that ended with an answer; a project run that was active at the last scan and now has an outcome (`lib/extras.ts:322-326`); a stretch of agent work of at least that long (start at the first `agent.spawn` while none is tracked, end at a `turn.complete` after which `$.agent.list()` holds no running, pending or waiting agent); a watched autopilot run ending. Two within 4 s give one notice. `done_notice` selects toast, sound, both or neither.
  - The row is drawn only for a live or just-ended project run or a watched autopilot run; two live runs share one segment that names `/runs`.
  - No pane opens without `/runs watch` or `/autopilot-watch`; a run that starts opens nothing.
  - The scan timer starts at `session.start` with a surface and from the band hook, runs at 15 s or 60 s, and stops with no surface or when the band is collapsed and no run pane is open.
  - The build card is unchanged (`lib/extras.ts:284-304`); `build_card: false` removes it and the start stamp.
- Cannot be verified locally: the chime (macOS only), pane placement below 110 columns, real launcher files changing under the reader. Unlisted workflow agents are not counted in the agent stretch; that is a stated limit.
- Risk: medium - the largest mod, and it writes the `STOP` file.

### 5. nextc-board
- Goal: The project pane from the project's own files with three tabs, and the `#` typeahead.
- Files: `nextc-board/hooks/register.tsx`, `hooks/lib/board.ts`, `hooks/lib/tasks.ts`, `tests/board-logic.test.ts`, `tests/board.test.tsx`, `README.md`.
- Depends on: 1
- Consumes / Produces: consumes kit `base`, `prompt`, `gitroot`; `lib/project.ts`, `lib/extras.ts:328-357` and the hud ranges in D1. Produces `/board [tasks | quality | off]`, pane id `board`, option `task_typeahead`, state keys `facts`, `ui`.
- Verify: `claude plugin validate ./nextc-board`; `claude plugin test ./nextc-board`; `tsc -p ./nextc-board` when available.
- Exit criteria:
  - `Live`, the activity block, `spark`, `dailyCost` and `sessions` are gone (`lib/project.ts:135-150, 186, 249-272`); tabs are overview, tasks, quality.
  - The path line is computed from files alone: explore done when `docs/proposal.md` or `docs/explore/state.json` exists, kickoff when `docs/architecture.md` or `.kickoff/state.json` exists, tasks under way until all are done, build done with a buildlog entry and under way while its top entry says in progress, aso done when `aso/.pipeline-state.json` exists.
  - The quality block shows the review ledger, and on its tab the changelog date and when tasks were last touched; no line depends on another mod.
  - The pane opens only on `/board`; while open it re-scans every 60 s on its own timer and re-reads only changed files; `/clear` closes it.
  - `[next task]` fills the fixed request (`register.tsx:1441`) and never a task's text.
  - `#` lists at most eight open tasks after the engine's rows; `task_typeahead: false` adds none.
- Cannot be verified locally: the pane's layout, which has never been seen on a real screen (`nextc-hud/README.md:235`).
- Risk: low - reads only.

### 6. nextc-critical
- Goal: The critical-review check with a row and one follow-up that fills by default.
- Files: `nextc-critical/hooks/register.tsx`, `hooks/lib/review.ts`, `tests/review-logic.test.ts`, `tests/critical.test.tsx`, `README.md`. `tests/kit.test.ts` from step 1 stays.
- Depends on: 1
- Consumes / Produces: consumes kit `base`, `prompt`, `row`, `edits`; `lib/extras.ts:7-199, 224-233` and the hud ranges in D1. Produces `/critical`, the four options, state keys `review`, `turnWork`.
- Verify: `claude plugin validate ./nextc-critical`; `claude plugin test ./nextc-critical`; `tsc -p ./nextc-critical` when available.
- Exit criteria:
  - `askLevelOf`, `resolveFollowup`, the `auto` value and every `$.settings.read` are gone.
  - `followup: fill` (default) puts the request into an empty prompt box once per set of waiting files and leaves a draft alone; `send` submits one message per prompt the person sent and falls back to fill when it has no grant; `off` does neither. No mode raises a toast.
  - The `SECURITY` rules hold: the grant is used up before the message leaves (`register.tsx:672-674`), only names of plain path characters are quoted and the model's reason never enters a message (`lib/extras.ts:120-127`), only paths that were sent are accepted (`182-199`).
  - The row is drawn only for files waiting and for a running reviewer; while the check is in flight, and after a review is done, the hook returns `next(e)`. The path floor still marks a file at once, with the check off or failing.
  - A failed or timed-out model call leaves the path floor's result.
  - The message text names `/critical` where it named `/hud review` (`lib/extras.ts:125`).
- Cannot be verified locally: a real Haiku reply and its cost; behaviour on a login that hides `prompt.submit` from user mods (`nextc-hud/README.md:170`).
- Risk: high - it calls a model on untrusted file content and can submit a prompt.

### 7. nextc-turn
- Goal: The used line, the proof line and the lesson offer as lines under the answer, with no band row and no ask.
- Files: `nextc-turn/hooks/register.tsx`, `hooks/lib/used.ts`, `hooks/lib/proof.ts`, `hooks/lib/lesson.ts`, `tests/used-logic.test.ts`, `tests/proof-logic.test.ts`, `tests/turn.test.tsx`, `README.md`.
- Depends on: 1
- Consumes / Produces: consumes kit `base`, `prompt`, `edits`; `lib/used.ts`, `lib/proof.ts:8-149, 188-211` and the hud ranges in D1. Produces `/lesson [off]`, the four options, state keys `used`, `proof`, `lesson`. `hooks/lib/proof.ts` keeps these declarations byte-identical to today's so the parity test still reads them: `END`, `CHECKS`, `NOT_A_RUN`, `VISUAL_RENDER`, `WRAPPERS`, `SEPARATORS`, `SHELL_EDIT`, `NO_EDIT`, `SHELL_EDIT_NAME` (`tests/proof-gate.test.mjs:38-61`).
- Verify: `claude plugin validate ./nextc-turn`; `claude plugin test ./nextc-turn`; `tsc -p ./nextc-turn` when available.
- Exit criteria:
  - One `turn.complete` hook appends, in this order, the proof line, the used line and the lesson line, only on the main loop, and keeps another plugin's text (`register.tsx:1614-1615`).
  - `gateLedgerPath`, `proofNudge`, `proofAsk`, `proofItems`, `proofText` and `isNudged` are gone; the mod never fills or submits for proof.
  - `proof_line: false` stops the tracking too; `verify_commands` still adds a project check.
  - A prompt that reads like a correction (`lib/proof.ts:192-204`) adds one dim line under that turn's answer naming `/lesson`; `/lesson` fills the `/learn-eval` request for three turns; `/lesson off` dismisses it; a credential-like prompt is not kept.
  - A typed plugin command that printed no text is still counted as a skill (`register.tsx:1737-1750`), `/lesson` excepted.
- Cannot be verified locally: whether a headless host shows the lines (`nextc-hud/README.md:398`).
- Risk: medium - the pattern copy must stay in step with the gate; the parity test guards it.

### 8. nextc-replay
- Goal: Replay Theater running on this build, quiet between turns, with its licence and change note.
- Files: `nextc-replay/hooks/replay-theater.mjs` (the verbatim copy from step 1, now modified), `types/index.d.ts`, `tsconfig.json`, `tests/replay.test.tsx`, `README.md`, `NOTICE.md`; `.claude-plugin/plugin.json` (option `hint`, licence).
- Depends on: 1
- Consumes / Produces: consumes the upstream copy placed by step 1. Produces `/replay`, pane id `replay`, option `hint`, state key `replay`.
- Verify: `claude plugin validate ./nextc-replay`; `claude plugin test ./nextc-replay`.
- Exit criteria:
  - The file's first two lines are upstream's copyright and SPDX lines; `NOTICE.md` names the source repository, the commit and every change in D8; `plugin.json` says `Apache-2.0`.
  - Band and pane hooks read `e.props`; drawn state is in `$.state`; a reload keeps the last replay.
  - The hint and the replay view mount in the test kit on both `terminal` and `desktop` (upstream uses `bold`, `inverse`, `gap` and `wrap: "truncate-start"`, `replay-theater.mjs:148, 166`; a prop a surface refuses is replaced).
  - A denied or failed edit is not recorded; a `Write` shows the diff against the text read before the call; a stored step holds at most 12 drawn lines.
  - The hint row shows after a main-loop turn with edits and hides when the next turn starts; `hint: false` never shows it; `/replay` works either way and says so when there is nothing to replay.
  - With no room for a pane the replay draws in the band (upstream's untested fallback, now covered by a test).
  - The edit is never delayed by more than the one pre-`Write` read.
- Cannot be verified locally: the pane taking the keyboard after the band button (upstream waits 200 ms for it, `replay-theater.mjs:113-118`), hotkeys, colours.
- Risk: medium - third-party code moved across an API change.

### 9. Retire nextc-hud and update the cross-plugin code
- Goal: The old plugin is a tombstone, the marketplace lists the mods, and every code file that named the old plugin is correct.
- Files (changed unless noted): `nextc-hud/` (delete `hooks/lib/`, `hooks/monitor.ts`, `hooks/projects.ts`, `sounds/`, `types/`, all seven test files; rewrite `hooks/register.tsx`, `.claude-plugin/plugin.json`, `README.md`; new `tests/tombstone.test.tsx`), `.claude-plugin/marketplace.json` (seven entries added, the old description rewritten), `tests/proof-gate.test.mjs` (1, 12-13, 36, 55), `nextc-ecc/hooks/scripts/proof-gate.js` (34-35, 139-142), `nextc-ecc/hooks/README.md` (14, 18), `nextc-core/scripts/install-rules.mjs` (22-24), `nextc-core/skills/autopilot/SKILL.md` (48).
- Depends on: 2, 3, 4, 5, 6, 7, 8
- Consumes / Produces: consumes `nextc-turn/hooks/lib/proof.ts` and `nextc-turn/hooks/kit/edits.ts` as the parity test's new sources. Produces the tombstone: `session.start` with a surface raises one toast; `/hud` returns the old-to-new table; no `userConfig`.
- Verify: `claude plugin validate .`; `claude plugin validate ./nextc-hud`; `claude plugin test ./nextc-hud`; `claude plugin validate ./nextc-ecc`; `claude plugin validate ./nextc-core`; `node --test tests/proof-gate.test.mjs tests/mod-kit.test.mjs tests/plugin-refs.test.mjs tests/autopilot-hooks.test.mjs tests/install-rules.test.mjs`; `node nextc-claude-toolbox/scripts/validate.js`.
- Exit criteria:
  - The parity test passes against the new paths and fails when one pattern in `nextc-turn` is changed (checked once, then reverted).
  - `proof-gate.js` keeps its ledger path; its comment no longer says a mod reads the folder, after a search confirms nothing in the repo reads `nextc-proof-gate` but the hook and its tests.
  - The autopilot skill and the hooks README name `nextc-runs` and `nextc-turn` where they named the old plugin.
  - The repo validator reports no failure and no version-mismatch warning for the new mods.
  - `grep -rn "nextc-hud\|/hud\b"` over the repo, leaving out `CHANGELOG.md`, `RELEASELOG.md`, `docs/qc/`, `docs/plans/` and `nextc-hud/` itself, finds nothing in code or tests.
- Cannot be verified locally: what an installed old copy does on `claude plugin update` (the reason for the tombstone); that the tombstone's toast is seen. Assumption: an update replaces the installed copy with the tombstone, as for any new version (`reference.md:125`).
- Risk: medium - deletes the old code; steps 2 to 8 must be green first.

### 10. Docs and changelog
- Goal: Every document describes the seven mods and nothing describes the old plugin as current.
- Files: `README.md` (19, 206, 231, 247), `docs/plugins.md` (8, 17, 23, 41, 72, 178-201), `CLAUDE.md` (3, 20, 45), `.claude/skills/release/SKILL.md` (26), `CHANGELOG.md`.
- Depends on: 9
- Consumes / Produces: consumes the commands, options and rows of D1 to D3 as built. Produces the migration text of D9.
- Verify: `node --test tests/plugin-refs.test.mjs tests/validate.test.mjs`; read-only check: the grep of step 9 now also finds nothing in `README.md`, `docs/plugins.md`, `CLAUDE.md` and the release skill except the tombstone's own row and section.
- Exit criteria:
  - `docs/plugins.md` has one short section per mod (job, commands, options, row, what it reads and writes) and a two-line tombstone section; the structure block and plugin counts match the marketplace.
  - `CLAUDE.md`'s gate table says to run `claude plugin test` for each mod touched, and its proof-pattern line names `nextc-turn`.
  - The release skill tests every mod, not one.
  - The changelog entry lists Added, Changed, Removed and Deprecated as in D9, including the lost options and the new follow-up default.
  - No document writes a mod name directly followed by a colon and a word.
- Cannot be verified locally: none
- Risk: low - prose.

### 11. Review and the commit gate
- Goal: The change is reviewed at the depth its risk needs and passes the repo's gate.
- Files: `docs/qc/critical-reviews.md` (one entry appended); fixes wherever a finding lands.
- Depends on: 10
- Consumes / Produces: consumes the full diff. Produces the review verdicts and the gate results for the report.
- Verify: `node nextc-claude-toolbox/scripts/validate.js`; `claude plugin validate .`; `claude plugin validate` and `claude plugin test` for each of the seven mods and the tombstone; `claude plugin validate ./nextc-ecc` and `./nextc-core`. The full root suite `node --test 'tests/*.test.mjs'` is the repo's commit gate (`CLAUDE.md:43`, fast and offline); as a full suite it needs user approval to run outside an approved autopilot run.
- Exit criteria: `code-reviewer` ran on the diff; `critical-reviewer` ran because `nextc-critical` can submit a prompt and reads untrusted file content and `nextc-context` writes a model-written file; CRITICAL and HIGH findings are fixed or answered; every gate command is reported with its result.
- Cannot be verified locally: none
- Risk: low.

### 12. On-screen check
- Goal: See what the tests cannot: the rows, panes, toasts and chime on a real terminal.
- Files: none (findings go back to the step that owns the mod).
- Depends on: 11
- Consumes / Produces: consumes the seven mods loaded with `claude --plugin-dir` once per mod.
- Verify: needs user approval to run (an interactive session). Check at 80 and 140 columns: the context row with icon, chart and delta after three turns; the row at heavy; an agent row appearing and leaving; `/crew`, `/board`, `/runs watch`, `/autopilot-watch` panes; the build card under a build command; the done toast and chime after a turn over 60 s; `#` typeahead; the critical row and a filled follow-up; the three lines under an answer; the replay hint, pane, hotkeys and band fallback; five rows stacked.
- Exit criteria: each item seen, or tagged "(unverified - needs a run on a real terminal)" in the report.
- Cannot be verified locally: all of it; that is the step.
- Risk: medium - layout defects are found only here.

## Risks and rollback

- **Doubled behaviour for a user with the old copy.** New mods beside an un-updated `nextc-hud` double rows, model calls and follow-ups. Mitigation: the tombstone, new pane ids, and an "uninstall the old plugin first" line in each mod's README. It cannot be prevented for someone who never updates.
- **Security surface moved, not changed.** The prompt-submit grant, the untrusted-content rules of the check, the handoff's unverified note and the `STOP` guard are carried over with their tagged comments; step 11's critical review exists for these. `followup: fill` by default lowers the exposure of the submit path.
- **Kit drift.** Guarded by `tests/mod-kit.test.mjs`; a kit change is one serial edit across up to six copies.
- **Pattern drift with the proof gate.** Guarded by the existing parity test, repointed in step 9.
- **Data loss.** The session history in the old mod's store and the 30 option values are not migrated, by decision. No project file is touched.
- **Unverified API facts the design avoids relying on:** several mods setting `$.ui.status` (none does), two plugins registering one command name (each name is unique; the old copy's `/autopilot-watch` is the one overlap and the tombstone removes it), reading another plugin's state (not used).
- **Session-scoped sources.** The upstream copy and the bundled API reference live in temporary folders; step 1 brings the upstream files into the repo, and the reference is laid again when the plugin-authoring skill loads.
- **Licence.** Apache-2.0 files inside an MIT-labelled repository with no root licence file; the notices and licence texts are shipped per mod, and the owner confirms (open question 10).
- **More rows in the busy cases** than the old single row; accepted as the cost of separation and stated in D3.
- **Rollback.** Before a release: revert the change; nothing outside the repo was written. After a release: the old plugin's code is in git at `9985963`; restoring `nextc-hud/` and its marketplace entry and releasing again brings it back, and users uninstall the mods. No stored data needs converting either way.
