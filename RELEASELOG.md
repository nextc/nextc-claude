# Release Log

## v1.11.8 (2026-12-14)

**The git-hook guard is stricter and stops blocking read-only git commands; several rules and skills ask for less.** `nextc-ecc`: `block-no-verify` now runs on every Bash call and blocks the ways past it that it had let through (a `git config` change to `core.hooksPath`, the `GIT_CONFIG_*` variables, a bypass piped into a shell), while a history tool's read-only `git blame`, `git log` and `git config --get` with hooks switched off pass, and text that only mentions a bypass is not blocked. Expect a `BLOCKED:` message where a bypass used to slip through; the denial says what to ask the user to run. `nextc-core`: the `agentic-awareness.md` rule is removed (the installer deletes an unedited copy), `practices.md` no longer sends every multi-file change to `planner` and `code-reviewer`, the two-attempt cap in `stop-and-diagnose.md` applies to costly and outward-facing actions, and a background session that must work in a worktree commits there. Skills: `/feature-dev` no longer triggers on single common verbs, `/bug-fix` asks for a root cause with evidence, and 33 skills have shorter trigger lists. Update `nextc-ecc` and `nextc-core`; the other plugins change in version only, apart from shorter trigger lists.

## v1.11.7 (2026-12-04)

**Two fixes to the agents and turn mods.** Every plugin command's output (`/nextc-crew`, `/nextc-ctx`, `/nextc-board`, `/nextc-replay`) no longer carries `+nextc-turn` in its label; `nextc-turn` now counts typed skills without hooking every command. The agents pane no longer says "No agents in this session yet." after agents ran and finished; it says how many ran. Update both if you installed them; the other mods are unchanged.

## v1.11.6 (2026-11-30)

**`nextc-hud` is gone from the marketplace. Uninstall it and install the mods you want.** Run `claude plugin uninstall nextc-hud@nextc-claude`; a copy left installed is no longer updated, and its row would double the new one. Then install the mods you want. Each is optional and needs Claude Code 2.1.323 or later:

```bash
claude plugin install nextc-context@nextc-claude    # context row: usage, cost, limits, per-turn chart
claude plugin install nextc-agents@nextc-claude     # agents pane
claude plugin install nextc-runs@nextc-claude       # autopilot and build monitors, done chime
claude plugin install nextc-board@nextc-claude      # project pane and # task typeahead
claude plugin install nextc-critical@nextc-claude   # critical-review check
claude plugin install nextc-turn@nextc-claude       # proof, used and lesson lines under each answer
claude plugin install nextc-replay@nextc-claude     # step through the last turn's edits
```

The same list is in the README's install section. Nothing else changed since v1.11.5.

## v1.11.5 (2026-11-30)

**`nextc-hud` is split into seven small mods. Uninstall it and install the ones you want.** After updating, run `claude plugin uninstall nextc-hud@nextc-claude`, then `claude plugin install <mod>@nextc-claude` for each mod you want. Until you uninstall it, `nextc-hud` has no features and shows one toast per session saying the same.
- `nextc-context`: the context row, with a weather icon, a per-turn chart and the last-turn change, plus the Compact and Fresh start buttons (`/nextc-ctx`).
- `nextc-agents`: the agents pane (`/nextc-crew`).
- `nextc-runs`: autopilot and build monitors and the done chime (`/nextc-runs`, `/nextc-autopilot-watch`).
- `nextc-board`: the project pane and the `#` task typeahead (`/nextc-board`).
- `nextc-critical`: the critical-review check (`/nextc-critical`).
- `nextc-turn`: the proof, used and lesson lines under each answer (`/nextc-lesson`).
- `nextc-replay`: step through the last turn's edits (`/nextc-replay`), adapted from Anthropic's claude-code-playground (Apache-2.0).

**Quieter by default.** No pane opens by itself. Crossing a context threshold raises no toast. The critical-review request is put in the prompt box instead of being sent. Each mod's row is hidden until it has something to say.

**What you lose.** `/hud usage`, `/hud advise`, `/hud costs` and the session history behind them are gone. Your old HUD option values are not carried over, so the mods start from their defaults.

## v1.11.4 (2026-11-29)

**Fewer agents, and the Fable agents cost about half as much.** `planner`, `architect` and `product-collision-analyst` now run at effort `high` instead of `xhigh`: in the plugins' own evals they scored the same or better for about half the cost. Six agents became something simpler. `ui-ux-developer` and `a11y-architect` are now the skills `design-implementation` and `/accessibility`. `/flutter-build` runs the Android build itself. `/unity-build` copies `BuildScript.cs` from its own templates, only when the file is missing. `/opensource-pipeline` does its packaging itself. `build-error-resolver` is gone: build errors are fixed directly. That leaves 18 agents instead of 24. If you spawned any of the removed agents by name, use the skill or build step that replaced it.

**Stricter secret checks.** `/flutter-build` now checks, in shell code, that the pubspec name and version are plain. It refuses a wider set of secret files as dart-defines, symlinks included, and its build commands take the flag only from the path that passed. The open-source forker and sanitizer share one pattern list that is the union of their old ones, which now also catches `postgresql://`, `mongodb+srv://` and encrypted private keys. The release gate stops if that list cannot be read, and it passes warnings only after each one is shown to be a placeholder. Update `nextc-core`, `nextc-ecc`, `nextc-flutter` and `nextc-unity` together.

## v1.11.3 (2026-11-28)

**A proof gate in `nextc-ecc`.** When Claude ends a turn having changed code with no passing check since, a new hook sends it back once to run the analyzer or tests that cover the change and report each command with its result; a task an agent marks done with its own unchecked edits stays open once. It runs nothing itself, never blocks a tool, skips docs, the session's scratchpad and files deleted since, and stays quiet while a subagent is still working, when Claude ends with a question, inside `/autopilot` runs, and with `PROOF_GATE=off`. `nextc-hud` stops sending its own proof follow-up while the gate is active, so you get one nudge, not two. Update `nextc-ecc` and `nextc-hud` together.

**`CLAUDE.md` is now short.** It keeps what Claude needs when working on this repo (5.6 KB, down from 38.7 KB); the full plugin reference, repository layout and rules list moved unchanged to `docs/plugins.md`, linked from the README. The README also lists the `nextc-claude-toolbox` install command.

## v1.11.2 (2026-11-28)

**Stronger shipped permission settings.** `settings/user-settings.json` now denies Claude's file tools access to more project secrets (`key.properties`, `secrets.json`, `credentials.json`, Firebase admin keys, `ApiKey_*.p8`, `*.pfx`, the Unity licence), to signing keys anywhere on disk, and to home-folder credentials (SSH keys, cloud CLIs, package registries, git and GitHub CLI, Docker, Gradle, fastlane). Force pushes are denied, and `git checkout .`, `git checkout -f` and `git stash clear` now prompt. These reach you only when you run `./setup-rules.sh`, which appends what is missing and backs your settings up first; installing or updating the plugins does not change your settings.

**Fixes for people working on this repo.** The pre-commit hook no longer lets its tests write commits, aliases and `core.bare` into the repository when you commit from a git worktree, and `setup-rules.sh` sets up the git hooks inside a worktree too. Two rule eval cases pointed at a heading that no longer exists, and a new offline test catches that. The plugins themselves only change version; updating is optional.

## v1.11.1 (2026-11-26)

**Housekeeping: Claude Code worktrees are gitignored.** `.claude/worktrees/`, where Claude Code keeps per-session working copies, no longer shows up as untracked in this repo. Nothing in the plugins changed; updating is optional.

## v1.11.0 (2026-11-24)

**Plans are designed before they are sequenced.** The `planner` now writes a Design section before any step: the numeric target and workload for each critical flow, the access patterns and the data model that serves them (keys, constraints, an index per hot query), what each critical path costs on the server and on the client, the limits it runs into, concurrency and failure handling, migration, and how the target will be proven. It sizes the plan to the change, plans the request and not the neighbourhood, and adds no tests to a project that has none. `architect` judges that design before the steps, and a plan that touches stored data with no design is a HIGH finding. `code-reviewer` gained performance, data-access and design-longevity checks. `/blueprint`, `/feature-dev`, `/team-feature-dev` and the kickoff architecture guide carry the same design through to verification.

**New rule: `engineering-bar`.** Always loaded (about 2.9 KB): five decisions to make before code that stores growing data, serves requests or runs every frame, plus what makes code last. Its checklist in the rule references lists the sources it was built from. The loaded rules now total about 35.7 KB.

**Evals for the planner, architect and code-reviewer** (`nextc-ecc/evals/`, five cases on an invented API, run with `claude plugin eval`). They cost model calls: a planner case is about $3 to $6 a run. Each case has run once per revision, so a pass is an example and not a rate.

**Default model and advisor: Opus with Fable advising.** `./setup-rules.sh` now sets `"model": "opus"` and `"advisorModel": "fable"` where you have not set them, once per machine; a later run never switches an advisor back on, and `--skip-model` declines. `enterprise/managed-settings.example.json` carries the same two keys. Claude Code gives a plugin no way to set them, so if you only install the plugins, type `/model opus` and `/advisor fable`. The advisor is experimental and its tokens bill at the advisor model's rates; a Fable advisor may bill to usage credits. Whether Opus with a Fable advisor does as well as Fable alone has not been measured here.

## v1.10.1 (2026-11-17)

**The HUD row is right after an idle compaction.** Claude Code can now compact a session while it is idle. `nextc-hud` counted that compaction but kept showing the old context figure, its "heavy" label and the `[ compact ]` button until the next reply. The row now shows the size of the compacted conversation at once, or `ctx –` when Claude Code does not report one.

## v1.10.0 (2026-11-17)

**The rules install themselves.** Nobody links rules by hand any more. `nextc-core` ships the rules and, on a fresh session start, copies them into `~/.claude/rules/nextc-claude` (references into `~/.claude/nextc-claude-references`) and refreshes them when the plugin updates. In the session that installs or updates them Claude is asked to read them first, so they apply right away; from the next session they load by themselves. A rule file you edited is never overwritten, and `install_rules` in `/config` turns it off. **If you linked the rules by hand before, you can delete those links after updating**; people working on this repo can keep `setup-rules.sh` for live edits.

**`/product-review`: did the product hit its kill criteria?** A new skill in `nextc-product` checks a shipped product against the experiment thresholds and kill criteria in its `/product-explore` memo, and reports each as met, missed, too early or unmeasured with the numbers behind it. A script computes every number and prints the report's table and conclusion, so a kill criterion is never called from a hunch or from one early reading. It measures from BigQuery (GA4 or Firebase export), the public App Store rating and numbers you report, and needs no key. `/product-explore` now writes the criteria block it reads. The BigQuery queries are new and have not been run on real data yet.

**`/flutter-visual-proof`: see a screen without a simulator.** A new skill in `nextc-flutter` renders the screens a change touched to images with one `flutter test` run, per locale and text scale, using the app's real fonts, icons and themes. Claude looks at the images, compares them with `docs/design.md`, and lists every text overflow. It adds a small render harness under `tool/visual/` on first use and takes a few seconds a run.

**`/hud advise`: which model did the work?** `nextc-hud` now records which model each turn and each agent ran on. `/hud advise` shows the last 30 days by model and points at agents that ran on an Opus or Fable session because the call named no model, agents that ran above their roster tier, and skills that ran mostly on Fable.

## v1.9.0 (2026-11-17)

**How much Claude asks is now a setting.** `nextc-core` has `ask_level` in `/config`: `normal` (the new default) asks before a heavy process nobody asked for, when a request can be read two ways, and before retrying a failed store upload; `less` is the behaviour of the last releases. **If you relied on that behaviour, set `ask_level` to `less` after updating.** `nextc-hud`'s follow-up messages follow the same setting. The setting is a fixed-choice option, which Claude Code supports from 2.1.271: on an older version `nextc-core` does not load, so update Claude Code first.

**Critical logic always gets a deep review.** A new `critical-reviewer` agent (Fable, with Opus as the fallback) reviews changes to auth, payments, user data, secrets, concurrency and schema, whatever their size, and its verdict is appended to the project's `docs/qc/critical-reviews.md`. `nextc-hud` checks each turn's changes with a small model, judged by what the code does, and asks for the review when none ran.

**Claude proves its work.** The rules now ask for the covering tests and the analyzer to run after the last edit, with each command and its result in the report. `nextc-hud` shows the proof under each answer from the commands that actually ran: `checked · flutter analyze ✓`, `check failed · …` or `not checked`. A piped or backgrounded check does not count as passing.

**More in `nextc-hud`.** An agents pane (`/hud agents`: who is on which task, with team task progress), a project pane (`/hud project`: tasks by milestone, builds, quality, the week's cost), skill and agent usage (`/hud usage`), session cost history (`/hud costs`), a card under build commands, a done chime, a `#` task typeahead, an offer to save a correction as a lesson, and a handoff file written in the background when context runs high.

**Build skills warn before building** when the analyzer reports errors or critical code changed with no review on record. They never refuse.

**For this repo:** a project-local `/release` skill, pre-commit checks in `CLAUDE.md`, and `bump-version.mjs` now refuses a version that is not higher than the current one.

Not yet seen on a real screen: the new panes, the row items, the proof line and the buttons. They are covered by 160 offline tests and by headless runs of the real engine.

## v1.8.2 (2026-11-16)

**The `nextc-hud` run pane opens by itself and collapses instead of closing.** When a build, explore, ASO or kickoff run starts in the project, the read-only pane opens without `/hud watch` (new option `auto_watch`, on by default); the mod notices the run from the state files, so no skill triggers it. The pane's Close button is replaced by Collapse and Expand: collapsed, it is one line with the run's last state. It collapses by itself once a run's outcome has left the row and expands for the next run. Only the frame's close mark or `/hud watch off` closes it. Autopilot runs still use `/autopilot-watch`.

## v1.8.1 (2026-11-16)

**`/hud watch` now says why no pane opened.** With no build, explore, ASO or kickoff run in the project it answers "Nothing to watch, so no pane was opened", lists where it looked and points to `/autopilot-watch` for autopilot runs. When the window has no room for a pane it says so before the text report. The watched run is recorded before the pane opens, so the pane's first draw shows the run rather than a placeholder.

## v1.8.0 (2026-11-16)

**`nextc-hud` is now an always-on HUD.** A row above the prompt is visible in every interactive session and shows context used, compactions this session, the session cost estimate, rate-limit use, and running or idle agents. It fits any width without wrapping.

**Session coach.** The row turns "heavy" at 50% context or 200k tokens and "act now" at 80% or from the third compaction, with one toast per crossing. Two buttons (also `/hud compact` and `/hud handoff`) fill a prepared `/strategic-compact` or `/session-handoff save` into an empty prompt box. They never send a prompt. Thresholds are options in `/config`.

**Build and pipeline monitor.** The row and a read-only pane (`/hud runs`, `/hud watch`) follow `/flutter-build`, `/unity-build`, `/product-explore`, `/idea-explore`, `/aso-pipeline` and the kickoffs from the state those skills already write. A quiet run says "quiet Nm" before it is marked stale.

**Unchanged:** the mod only observes. It makes no process, network or model calls, never submits a prompt, and the autopilot `STOP` file is the only file it writes. The row, the warning states, the buttons, the autopilot monitor and the "used this turn" line were all checked on screen in a terminal session. Turn the row off with `/hud off` or the `always_on_row` option.

## v1.7.0 (2026-11-16)

_Published for a few minutes as 1.6.17; renumbered as a minor release because of its scope. There is no separate 1.6.17._

**A renovation of the whole project, driven by what real sessions showed.** Seven weeks of session history showed the main frustration was being asked too much (43 "stop asking" messages against 20 corrections), the main cost was long sessions, and the most-used tools (`/flutter-build`, `/autopilot`) had repeatable faults.

**Asking less (rules).** The 15 rule files were rewritten: about 75 KB always loaded became about 30 KB. Claude asks only for actions your permission settings mark `ask` and for real product or design choices, in one batched question; skills you invoke and "don't ask" approvals cover their own builds, uploads, tests and commits. The per-reply Skills/Agents/Rules block is gone. A direct instruction to change something is no longer answered with a confirmation question. Code review after writing code is sized to the risk, design proposals are one concrete question, and the docs sync is a one-line offer. On the rules eval (21 cases, 3 runs each) the rewrite passes 62 of 63 against 59 of 63 before, at 42% lower cost per run.

**`/flutter-build` and `/unity-build` (nextc-flutter, nextc-unity).** One question up front (platforms, iOS lane, APK or AAB, release notes) and nothing after unless something fails. The release notes are drafted in the main session. The version bump and an "in progress" buildlog entry are written before the long wait. The main session runs the iOS upload lane and waits for it to exit, then reports built, uploaded and distributed separately, marking anything the log does not prove as unconfirmed. TestFlight is the default lane and Android App Bundles are supported. A new upload guard blocks re-uploading a build number already logged as uploaded. `/unity-build` no longer discards uncommitted work.

**`/autopilot` (nextc-core).** Runs no longer stop mid-step: `claude -p` was stopping background workers 10 minutes after its last turn, so workers now run in the foreground. A relaunch continues from the earlier worker's edits. The decider runs on Fable at effort high with an Opus xhigh fallback and a cap of 30 calls per run. The budget covers the whole run and is required. Plan mode asks standing defaults once and lists what the run cannot verify. The guard now parses shell properly and closes about 30 bypasses. New launcher commands: `status`, `estimate`, `sandbox-check`, `relocate`, `clean`.

**Pipelines rebuilt (nextc-product, nextc-aso, nextc-project-kickoff).** `/product-explore`, `/idea-explore`, `/aso-pipeline` and both kickoffs now run in the main session, because their orchestrator agents could not ask the user anything. Product and idea exploration work from evidence records with verbatim quotes and links, checked by a script, and end in a short decision memo. ASO works from live App Store data with a mechanical limits check; App Store Connect and Play keys are optional and given at run time. Kickoffs use `flutter create` and unpinned `flutter pub add` with a package check, resolve Unity package versions for the installed editor, and fail if a proposal feature is missing from the architecture doc. pm-skills, marketingskills and aso-skills are now optional. Agent definitions went from 54 to 23.

**New optional plugin: `nextc-hud`, a mod.** `/autopilot-watch` follows a running autopilot run live (step, worker, decider calls, estimated cost against budget) with a Stop button, and each answer can end with a line naming the skills and agents it used. It only observes. Needs Claude Code 2.1.323 or later.

**Cleanup.** Five hooks that measurably did nothing were removed (three gate hooks remain). The shipped settings add `ask` rules for destructive commands and `git push` and `deny` rules for secret files, and `setup-rules.sh` merges them and has a `--check` mode. Six `nextc-ecc` skills that duplicated built-ins were removed and the rest revised (14 remain); `save-session` and `resume-session` became `session-handoff`. The validator enforces more of the repo's own conventions, and `scripts/bump-version.mjs` sets the version everywhere in one command.

**Removed flags and names to know.** `/product-explore`: `--quick`, `--no-collision`, `--branch`, `--export` (and `--deep-dive` is now `--update --topic`). Kickoffs: `--full` and `--minimal` (use `--stop-after` and `--docs-only`). `/aso-pipeline` modes are now `run`, `audit`, `express`, `status`. After updating, re-run `./setup-rules.sh`.

## v1.6.16 (2026-11-02)

**`/flutter-kickoff` offers to set up iOS signing (nextc-project-kickoff).** After scaffolding, the kickoff offers to run `setup-ios-signing.sh` (the fastlane-ios-signing project's script) for one of the teams in your `~/.fastlane-nextc/config/teams.json`, so the new project has the `ios/fastlane/Fastfile` that `/flutter-build` builds iOS through. The script is found via `$IOS_SIGNING_SETUP_SCRIPT`, `~/.fastlane-nextc/setup-ios-signing.sh` or `PATH`; if none matches, the kickoff asks you for the path or to skip. `--ios-signing <team>` runs it without asking and is the only way it runs in `--auto` modes. The `create_app_id`, `signing_bootstrap` and `configure_signing` lanes are still yours to run; the summary lists them.

## v1.6.15 (2026-10-23)

**`/autopilot` can launch the run for you (nextc-core).** After you approve the plan, ask Claude in that session to launch it ("launch the run for me"). It runs the launcher in the background, tells you the run id and the STOP command, and reports how the run ended. Without that request it still hands you the launch command. If the launch is refused, you get the command to paste.

## v1.6.14 (2026-10-22)

**Re-run `./setup-rules.sh` after pulling.** It now merges `settings/user-settings.json` into `~/.claude/settings.json`: narrow allow rules for Flutter builds and the `flutter-builder` fastlane lanes, plus auto-mode exceptions. It needs `jq`.

**New: `/autopilot` (nextc-core)** runs an approved plan to the end with nobody watching.
- **Plan mode** turns a plan into steps you approve once, then prints a launch command.
- **The launcher** (`nextc-core/scripts/autopilot-run.mjs`) runs a session with permission checks off. It works in a local clone of the repo, inside the OS sandbox, with a guard hook.
- **What the run never does:** push, upload to a store, publish packages, or run a deploy command before that deploy has passed its compatibility check.
- **Questions** go to the new `autopilot-decider` agent (Fable, falling back to Opus).
- **Failures** follow `stop-and-diagnose`, with up to 5 diagnosed retries.
- **The end result** is a branch for you to review and push, with a `report.md` listing every question, answer, decision and failure, plus the run's cost.
- **STOP and resume:** `touch ~/.claude/autopilot/<run-id>/STOP` stops it, and running the same command again resumes it.
- **Live demo runs** confirmed resume after Ctrl-C, STOP mid-step, the deploy gate (refusing, then allowing after the check passed) and the out-of-reach rule. Ctrl-C's new ledger label and decider-directed retries 3 to 5 haven't come up in a live run yet.

**Rules.** `git-workflow`, `heavy-commands`, `stop-and-diagnose`, `testing-policy`, `project-docs` and `agents` each gain an exception that applies only inside an approved autopilot run.

**Fixes.**
- **`block-no-verify` (nextc-ecc):** a local, quote-aware script replaces the `block-no-verify@1.1.5` npm package. The package blocked any command that mentioned `-n` near `git commit`. The new script still blocks `--no-verify`, `commit -n` and overriding `core.hooksPath`.

**Tests and evals.**
- **`tests/`:** Node tests for the hook and launcher scripts. Run them with `node --test 'tests/*.test.mjs'`. They need no install and make no model calls. Releases now run them.
- **`rules-evals/`:**
  - eval cases for all 15 rules (19 cases);
  - `tune.mjs`, which proposes, probes and selects rule edits and tunes every rule by default. Both cost model calls.

**Rule change.** `ui-ux-design` rule 2 allows a high-alpha accent tint on the one primary action of a glass-style screen.

## v1.6.13 (2026-10-15)

**Re-run `./setup-rules.sh` after pulling.** Rule references moved from `rules/nextc-claude/references/` to `rules-references/`, symlinked to `~/.claude/nextc-claude-references/`, because Claude Code loads every `.md` under `~/.claude/rules/`, subfolders included. The always-loaded rule text is 19% smaller; `verify-before-claim` went from 124 to ~80 lines, and duplicate text was removed from `git-workflow`, `latest-spec-wins` and `practices`. No obligation was dropped. A new before/after eval harness (`rules-evals/`) measured the trim at 28/28 on both sides, with about 18% lower cost per run.

**Fixes.**
- The `verify-before-claim` Stop hook never fired; it now reads `last_assistant_message` and uses the documented block format.
- The secret scanner now catches Anthropic, OpenAI project, GitHub, Slack, Google and Stripe keys in every staged text file, including on `--amend`.
- Git hooks only start on git commands, and the safety gates block if they fail to start.
- Reference docs under `agents/references/` were being loaded as agents; they moved to `<plugin>/references/`.
- `setup-rules.sh` now lists all 8 plugins.
- `nextc-core` declares `nextc-ecc` as a dependency.
- The validator is synced to the current spec and gains check S13.
- Stale model and tool names fixed.

**Decisions.**
- Fable stays on the leader agents, with full plan-billing rules.
- Skill descriptions need a portable "Use when …" clause (35 updated).
- `low` effort is allowed only for read-only scan workers.
- After the affected tests pass, the full test suite is offered, not run.
- Changelog updates are suggested only at completion points.

**Workflow.**
- `blueprint` plans record decisions, not code, and need approval before they run.
- In `team-feature-dev`, fixes go back to the original worker.
- `feature-dev` classifies work by size first.
- Kickoff seeds `AGENTS.md` plus a thin `CLAUDE.md`.
- One shared eval convention.
- An optional, advisory `enterprise/` rollout kit.

## v1.6.12 (2026-10-15)

**Orchestrators now stop their teammates once the work is in.** A background teammate does not exit when it finishes — it parks at an idle prompt (by design, so it can take follow-up work) and keeps its full context and process alive until something stops it. Orchestrations consumed teammates' reports and moved on without stopping them; in one run eleven idle teammates held ~1.9M tokens for hours. The `agents` rule gains a **Teammate Teardown** section: whoever spawns a teammate stops it with `TaskStop` as soon as its final report is consumed, confirms with `ListAgents` that none of its spawns is still listed, and never stops a teammate mid-work. `team-feature-dev` (Phase 8, lead conduct, worker preamble), `flutter-build` + `flutter-builder` (Step 4e — the TestFlight "only after fastlane exits" gate is kept) and `unity-build` now use `TaskStop` in place of the legacy `shutdown_request` handshake. The rule's old explanation — that teammates linger because their `tools:` lacks `SendMessage` — was wrong and is corrected; `SendMessage` stays required because a teammate's plain-text output never reaches the lead.

## v1.6.11 (2026-09-29)

**Fable-tier agents default to Opus on plans that bill Fable to usage credits.** On Pro and Team standard seats, Fable isn't part of plan limits — every use is charged to usage credits after a consent prompt. The `agents` rule's plan-aware fallback now has Fable-tier agents (`planner`, `architect`, `ie-team-lead`, `product-collision-analyst`) run on Opus by default on those plans, switching to Fable only after the user opts in for the session. Max and premium seats, where Fable is included, are unaffected.

## v1.6.10 (2026-09-29)

**Leadership agents run on Fable, pipeline orchestrators on Opus — with system-wide cost guardrails.** `planner`, `architect`, `ie-team-lead` and `product-collision-analyst` — the roles that plan, architect, or synthesize many agents' output — now run on `model: fable` (effort stays `xhigh`). `product-explorer` and `aso-director`, which direct whole pipelines and make their scope calls, move from Sonnet to Opus. Because the `agents` rule applies to every project and Fable is the most expensive tier (API bill and subscription usage limits), the rule now treats Fable as a closed list: only roster-listed agents use it, never fanned out or used as workers, never an escalation target on failure, and falls back to Opus when Fable is unavailable on the user's plan or its usage limit is hit. The roster, `CLAUDE.md`, `blueprint`, `feature-dev`, `team-feature-dev`, `idea-explore` and `product-explore` (whose cost table now counts "Premium calls (Fable/Opus)") are synced, and `/validate` accepts `fable` as a model shorthand.

**UI/UX rule: semantic colour palettes must pass three tests.** `ui-ux-design` gains §1b — a categorical colour encoding is rejected if the accent already means something else, if any hue fails text contrast at its real size, or (a hard stop) if the colour could answer a question the screen is asking.

## v1.6.9 (2026-09-22)

**nextc-ecc hooks.json no longer trips a plugin-load warning.** Claude Code was reporting `unknown keys "description" ... "id" in hooks.PreToolUse[0] ... and 11 more ignored` on every load. Per the official hooks docs, a matcher group accepts only `matcher`, `hooks`, and `timeout`, and the only supported `description` is a single top-level one — so the per-group `description` and `id` keys (8 groups, 16 keys) were being silently dropped. They are removed, the one supported top-level `description` is added, and hook behavior is unchanged. The per-hook notes (purpose, tunables, disable env vars) now live in a new `nextc-ecc/hooks/README.md`. `validate.js` used to label hook findings by the removed `id`; labels are now `<event>/<matcher>/<script file>` so the two `Bash` PreToolUse hooks stay distinguishable.

## v1.6.8 (2026-08-24)

**Flutter kickoff now produces one store identifier for both platforms.** `flutter create` derives the Android application ID and the iOS bundle ID with different rules — Android keeps underscores (`com.org.my_app`) while iOS/macOS camelCases them away because Apple bundle IDs forbid underscores (`com.org.myApp`) — so any multi-word product name shipped diverged identifiers (verified against Flutter SDK 3.44.0 `create_base.dart`). The `flutter-kickoff-agent` Identity Gate now derives and confirms a single `app_id` (`[org].[product name, lowercased alphanumerics only]`) alongside the Dart package name and writes it to `decisions.json`; a new `flutter-scaffolder` Step 1b stamps that id onto `applicationId` in `android/app/build.gradle(.kts)` and every `PRODUCT_BUNDLE_IDENTIFIER` in the iOS/macOS pbxproj (preserving the `.RunnerTests` suffix), then greps both files to verify before installing dependencies. Android's internal `namespace` and the underscored Dart package name are deliberately unchanged; Unity kickoff was already unaffected.

## v1.6.7 (2026-08-05)

**Heavy commands now require the user's approval.** New `heavy-commands` rule (15th): product builds (`flutter build`, `xcodebuild`, gradle, Unity batch, `npm run build`), running apps on simulators/emulators/devices, dev servers/watchers, and other long-running resource-heavy processes must never start without the user's explicit request or approval — agents launching builds and simulator runs unprompted were making the laptop crawl. Fast static checks (analyzer, lint, typecheck, format) stay automatic. Approval is scoped: invoking a build skill approves only that skill's own builds; a different heavy action (build → simulator) needs a fresh ask; subagents inherit the gate. All conflicting specs synced: `feature-dev`/`bug-fix` build checks are ask-first, `verification-loop` distinguishes user invocation (approved) from programmatic invocation (must ask), `build-error-resolver` may re-run only the approved build and never escalate to simulators/dev servers, and `verify-before-claim` #9 / `ui-ux-design` #7 now defer to the gate — if a rendering run is declined, the visual claim is tagged unverified instead of launched anyway.

## v1.6.6 (2026-08-05)

**doc-keeper is now approval-gated, sonnet-powered, and bound to real data.** The `doc-keeper` agent upgraded from haiku/medium to sonnet/high and no longer auto-spawns: the `project-docs` rule's "spawn at the end of any code-changing response" flow is replaced with suggest-then-approve — a doc sync is suggested only at proper completion points (feature completely built, milestone done, fix confirmed, architecture decision finalized) and spawns only after the user says yes; otherwise doc updates stay user-driven via `/update-docs` (whose invocation counts as approval). Both the agent and the skill gained a "Real Data Only (CRITICAL)" mandate: every fact written to docs must be verified in-session against actual git output, file contents, or command output — no invented numbers, dates, versions, paths, API shapes, or behavior; unverifiable values are marked `*(unverified — needs check)*` or omitted. All auto-spawn echoes synced: `feature-dev`/`bug-fix`/`cleanup`/`team-feature-dev` Phase 8 doc steps now suggest instead of spawn, `git-workflow` pre-commit no longer spawns doc-keeper unasked, and the roster, project CLAUDE.md, and `/validate`'s `MODEL_TIER_TABLE` (schema.js) all record the new sonnet tier.

## v1.6.5 (2026-07-31)

**TestFlight distribution no longer gets killed mid-flight on parallel builds.** The v1.6.4 builder-reaping logic had a hole: `upload_to_testflight(distribute_external: true)` keeps running *after* the upload transmits — polling Apple processing (5–15 min), then setting the `FL_CHANGELOG` release notes and submitting the build to the external tester group. The `flutter-build` both-platforms path reaped the iOS builder as soon as it reported "done", killing that fastlane process, so testers got neither the build nor the notes. Fixes: `flutter-builder` now defines `release_testflight` as complete ONLY when the fastlane process exits (run in background — foreground Bash's 10-min cap is shorter than Apple's processing wait), never reports Phase 6 or approves shutdown while the lane runs, and reports post-upload failures as "upload transmitted, distribution UNCONFIRMED" instead of blindly retrying; the `flutter-build` skill gained a Step 4e TestFlight completion gate that withholds `shutdown_request` until the builder's final (lane-exited) report.

## v1.6.4 (2026-07-07)

Hardened the Flutter/Unity build pipelines against two build-session failure modes.

**Buildlog "What's new" is now drafted BEFORE the build.** Its content is git-range-derived (independent of artifacts), so it's drafted and approved first — only the mechanical metadata (status, artifact sizes) is filled in after. This makes the approved text available to seed a TestFlight `FL_CHANGELOG`, and makes a cancel at the review gate abort *before* wasting a (slow) build. Flutter builder Phase 5 splits into 5A (draft) / 5B (write); Unity gains a pre-build draft step (Step 4b) with Step 9 becoming write-only, and the `MODE: full` fallback splits F6 into F6a/F6b. The `whats-new` return contract now yields just the approved `### What's new` block (`===WHATSNEW_*===`), with the caller owning metadata assembly.

**Parallel background builders are now reaped.** `flutter-build`'s both-platforms path spawns `build-android`/`build-ios` as background teammates; it now sends each a `shutdown_request` and awaits `shutdown_response` as soon as their reports are consumed, so an idle-but-un-reaped builder no longer parks as a zombie. `unity-build` gained a defensive threading rule (helpers run foreground, or must be shut down if ever backgrounded).

## v1.6.3 (2026-07-02)

**Standard build-artifact location.** `flutter-build` and `unity-build` now move the final APK/IPA to the **root of each stack's build directory** — `build/` for Flutter, `Builds/` for Unity — instead of leaving them nested in `build/app/outputs/apk/release/`, `build/ios/ipa/`, `Builds/Android/`, or `Builds/iOS/ipa/`. One predictable, canonical file per platform, across the flutter / xcodebuild / fastlane output paths, in both the builder agents and their `MODE: full` fallbacks. This supersedes the builders' prior "rename in the original output directory, never move" rule.

## v1.6.2 (2026-07-02)

Team-shutdown reliability + a rule swap.

**Every agent can now shut down cleanly in a team.** Added `SendMessage` to the `tools:` of all 50 agent definitions that were missing it. In practice the `tools:` allowlist gates team-coordination tools (contrary to the Claude Code docs' "always available" claim): a teammate without `SendMessage` physically can't reply `shutdown_approved`, so it finishes its work and parks as an idle "zombie", re-emitting idle pings while `shutdown_request` is a no-op. A new `agents.md` enforcement rule requires `SendMessage` in every agent's `tools:` so this can't regress.

**Rules.** Removed `minimal-fix-scope` (at the user's direction; all 9 references synced so nothing dangles) and added **`stop-and-diagnose`** (CRITICAL): when something is not as expected — a command fails, output is wrong, a build/upload/deploy errors — STOP and diagnose before repeating or varying the action. No blind retries; read the full evidence before naming a cause; every irreversible/outward-facing action gets a fresh approval gate (a prior "proceed" never authorizes a retry) and you first confirm the "failure" is even real; change one variable at a time; escalate to "wrong approach" rather than looping. Rule count stays 14.

## v1.6.1 (2026-07-02)

Harness-currency + iOS build tooling + three rule additions.

**Team orchestration synced to Claude Code v2.1.178.** `TeamCreate`/`TeamDelete` were removed from the harness (the team now forms on the first `Agent` spawn and cleans up on session exit; `Agent`'s `team_name` is accepted but ignored). Purged every stale reference across `team-feature-dev`, `team-builder`, and the `agents.md` rule, and gave `/team-feature-dev` Phase 8 a bounded-wait + manual-kill shutdown fallback (the harness documents teammate shutdown as "can be slow").

**Fastlane signing/env for iOS builds + a full Unity fastlane path.** `flutter-build` and `unity-build` now read the project's fastlane setup and fill the env vars its lanes need (nextc `~/.fastlane-nextc` config-file convention: preflight the signing config, auto-fill `FL_CHANGELOG`/`TESTFLIGHT_GROUPS`/`IOS_SIGNING_CONFIG`, never touch `MATCH_PASSWORD`; generic dotenv fallback for other Fastfiles). `unity-build` gained a sign-only fastlane iOS path (lanes on `Builds/iOS/Unity-iPhone.xcodeproj`) that replaces raw `xcodebuild` when a root `fastlane/Fastfile` exists. Signing secrets stay out of the repo and out of logs.

**Rule additions** (distilled from a cross-session UI/layout failure): `verify-before-claim` #9 — a visual/UI deliverable's authoritative source is the rendered screen, not `analyze`/tests; `ui-ux-design` #7 — scientific layout, structure before polish, use the installed design skill; `practices` — vague asks get confirmed not guessed, "reasoning tokens ≠ thinking", and a new "Substance Over Ceremony" section.

## v1.6.0 (2026-06-17)

Best-practice gems migrated from two MIT-licensed reference repos — obra/Superpowers and affaan-m/ecc — now vendored under the gitignored `reference-oss/` (with `update.sh` to refresh them). Ten skills, two agents, three hooks, one rule, and one reference were added, plus seven enhancements to existing skills/rules/agents. Every migrated artifact credits its source inline; the repo validator passes all 242 checks.

**New skills.** `/blueprint` (cold-start multi-PR/multi-session construction plans, the layer above `/feature-dev`), `/adversarial-review` (two independent reviewers must both pass before high-stakes output ships), `/production-audit` (local-evidence 0-100 ship/block readiness with hard score caps), `/agent-self-evaluation` (5-axis evidence-backed self-scorecard), `/writing-skills` (TDD-style pressure-testing of skill docs), `/finishing-branch` (merge/PR/keep/discard menu with worktree-safe cleanup, reconciled with `testing-policy.md`), `/code-tour` (persona-targeted CodeTour `.tour` walkthroughs with verified anchors), `/canary-watch` (post-deploy live-URL verification; browser checks via cloakbrowser), `/interface-polish` (web/CSS polish recipes, governed by the ui-ux-design rule), and `/rules-distill` (promote principles recurring across skills into rules, user-approved per candidate).

**New agents.** `spec-miner` (opus) extracts Requirements/Invariants with stable IDs from a brownfield codebase to `docs/spec/`; `a11y-architect` (sonnet) is a WCAG 2.2 AA accessibility specialist.

**New hooks (nextc-ecc, 6→8).** `loop-scope-guard` (PostToolUse-style loop + scope-creep detection, stderr-only), `fact-force-guard` (denies a destructive bash command once until targets+rollback+instruction are stated; optional opt-in first-touch edit gate), `pre-commit-quality` (on `git commit`, blocks staged secrets/`debugger`, warns on `console.log` + non-conventional subject). All three behavior-tested; each disable-able via env.

**New rule + reference.** `skill-authoring.md` (rule #14) encodes the SDO principle — a skill `description` states purpose+trigger only, never the workflow, or agents follow the summary and skip the body; six existing descriptions were de-leaked accordingly. `references/agentic-security.md` (owned by `safety.md`, which gains a "Rule 4: Agentic Security") distills the untrusted-content boundary, sanitization, least agency, isolation, kill switches, and memory trust.

**Enhancements.** `practices.md` gains "Receiving Review Feedback" (no performative agreement, verify before implementing, YAGNI-check); `bug-fix` enforces the 3-fix→question-architecture rule; `team-feature-dev` adds file-path artifact handoff + a durable progress ledger; the `planner` agent adds Consumes/Produces interface contracts; `agents.md` gains parallel-dispatch craft.

## v1.5.15 (2026-06-17)

`/flutter-build` becomes fastlane-aware for iOS, enabling cross-laptop signed builds without per-machine certificate setup.

**`nextc-flutter` — fastlane-aware iOS builds (`skills/flutter-build/SKILL.md` + `agents/flutter-builder.md`).** When `ios/fastlane/Fastfile` is present, iOS builds are routed through a fastlane lane (shared code-signing via `match`, so the build is reproducible on any laptop); when it's absent, the build falls back to the existing `flutter build ipa --export-method ad-hoc` path. Android is unaffected. With fastlane detected, the skill asks which lane to run — **ad-hoc** (default, matches prior behavior), **app-store**, or **testflight** (build + upload). Lane names resolve by convention (`build_adhoc` / `build_appstore` / `release_testflight`) with a `fastlane lanes` discovery fallback to stay project-agnostic, and the invocation prefers `bundle exec fastlane` when an `ios/Gemfile` exists. Phase 4 artifact rename handles the fastlane IPA landing in `ios/` rather than `build/ios/ipa/`. Two limitations are surfaced to the user at confirm time: the fastlane path always builds **release** (so the release/profile/debug mode applies to Android only), and `--dart-define-from-file` is not applied to the iOS build because the Fastfile owns the `flutter build ios` invocation.

## v1.5.14 (2026-06-08)

Verify-before-claim gains an enforcement hook and a sharper top-line; the testing rule becomes a nuanced four-case policy.

**`nextc-ecc` Stop hook — `hooks/scripts/verify-before-claim-scan.js` (new).** Scans the final assistant message for the hedge/unverified phrases enumerated in `verify-before-claim.md` (e.g. "should work", "I believe", "this will compile", "we already have") and surfaces a verify-or-tag reminder. Ships defaulting to `context` mode (a non-blocking note fed back to the model so it self-corrects); also supports `warn` (user-facing one-liner), `block` (forces one re-check, loop-guarded), and `off`, selectable per-user via `VERIFY_HOOK_MODE`. Phrase list overridable via `VERIFY_HOOK_PHRASES`; skips turns that already self-tagged `(unverified`. Documented limitation by design: it catches *hedged* inference only — a confidently-stated wrong fact has no lexical tell and passes through. Hook contract verified against the official Claude Code hooks docs.

**`rules/nextc-claude/verify-before-claim.md` — "The One Line".** A sharp operational heuristic hoisted to the very top: consult the source that *directly* answers the question, not a proxy that merely implies it; execution and the live system *are* the state, while configs/caches/prefs/memory are only evidence about it — *absence in a proxy is not absence in reality*. Distills the long rule into one sentence that survives under momentum.

**`rules/nextc-claude/no-auto-testing.md` → `testing-policy.md` (renamed + rewritten).** From a blanket "never touch tests" into four cases: (1) no TDD and no auto-run of the full suite, ever, unless asked; (2) project with no tests → fully hands-off (never write, scaffold, run, or even suggest); (3) change touches code an existing test covers → auto-update those tests and run only the affected ones (never weaken an assertion just to pass); (4) change touches uncovered code → suggest coverage and wait for explicit approval. Rule name synced across `CLAUDE.md`, `README.md`, and the `feature-dev`, `bug-fix`, `team-feature-dev` (lead-conduct), and `verification-loop` skills.

## v1.5.13 (2026-06-04)

`verify-before-claim` upgraded to cover internal and runtime claims, not just external libraries/APIs/services. Inference is not proof.

**`rules/nextc-claude/verify-before-claim.md` (upgraded in place).** Rule rewritten to extend its scope from "external libraries/SDKs/APIs/services only" to any claim where being wrong breaks the code or misleads the user. New framing at the top: *Inference is not proof — recall, guess, "it's probably like X", and "based on similar code" all count as inference and must be replaced by an authoritative lookup before the claim lands.* Authoritative source per claim type now explicit: external → MCP / Context7; internal (what code does, what's in a file, repo state) → `Read` / `Grep` / `Glob`; runtime (build, lint, test, migration, what a command outputs) → `Bash` execution. Mandatory Verification Triggers regrouped into **External** (1–4), **Internal** (5–7: schema-from-filenames, asserting what repo code does without `Read`, repo-state claims without checking), and **Runtime** (8: build/lint/test/migration claims must be executed, not deduced). "When You Can Skip" tightened to require proof from **this session** — "I read this file last week" and "known stack" explicitly disqualified. Red-flag phrase list extended with internal/runtime-specific tells ("it probably", "would return", "we already have", "this will compile/build/pass"). "How to Verify" promotes `Read`/`Grep`/`Glob` (#3) and `Bash` (#4) to first-class verification tools. Self-Check and Enforcement reworded to drop the "external" framing throughout.

**Stale-echo sync per `latest-spec-wins.md`.** `practices.md`: two `verify-before-claim` cross-references broadened from "external library/API/service" framing to cover internal claims too. `latest-spec-wins.md`: own cross-reference to `verify-before-claim` reframed from "facts about external systems" to "not asserting any fact (external or internal) without proof"; the actual distinction between the two rules is now stated as *asserting unverified facts* vs. *which version of the spec is canonical across time*, not external vs. internal. No plugin agents/skills reference the rule by name, so no plugin-side echoes. Past `CHANGELOG`/`RELEASELOG` entries left as dated history.

**Rule count unchanged** (13) — this is an in-place upgrade, not a new rule.

## v1.5.12 (2026-05-30)

New global rule capturing spec-supersession discipline; pairs with v1.5.11's `minimal-fix-scope`.

**`rules/nextc-claude/latest-spec-wins.md` (new, mandatory CRITICAL, all projects).** The most recent valid instruction is the canonical spec; every recorded version of the prior spec (`docs/`, code, comments, `README.md`, `CLAUDE.md`, rule files, error messages, test names, examples) must be brought current in the same response that adopts the change. Two branches: **Branch A** (non-conflicting refinement or extension) — adopt as final and propagate to every record of the old version; **Branch B** (conflicts with a deliberate prior decision) — STOP, present old vs. new side-by-side naming where the old lives, ask the user to decide, then run Branch A on the loser. Names the "stale echo" anti-pattern — comments, error messages, test names, README examples still quoting the old spec — as a CRITICAL review issue, equal in severity to a missing error log under `safety.md`. Explicitly composes with `minimal-fix-scope.md`: the behavioral change stays minimal; the documentary sync of an *authorized* spec change is required, not scope creep. Cross-references `project-docs.md`, `practices.md` Think Before Coding, and `verify-before-claim.md` to delineate scope.

**Wiring.** `CLAUDE.md` rule count bumped 12 → 13 with `latest-spec-wins` added to the list; `README.md` rule count and list synced to match.

## v1.5.11 (2026-05-28)

New global rule capturing fix-scope discipline.

**`rules/nextc-claude/minimal-fix-scope.md` (new, mandatory CRITICAL, all projects).** A fix changes only what's required to resolve the reported problem; it must not alter — deliberately or as a side effect — UI/UX, animation/motion, visual design, business logic, user flow, API/output/data contracts, or any observable behavior. When the only correct fix genuinely requires changing how something works, the rule mandates STOP-and-ask: present the minimal fix, the change-how-it-works fix (naming exactly what observable thing changes), and the tradeoff, then wait for explicit approval (which does not carry to the next change). Names the "while I was in there" anti-pattern — cleanups, renames, default changes, bundled unrelated fixes — as forbidden without asking, and distinguishes itself from `practices.md` Think Before Coding (interpreting the request) and `ui-ux-design.md` Consistency (applying an already-approved UI change). Enforcement parity with `safety.md`. Motivated by a performance fix that silently rewrote a UI animation without asking.

**Wiring.** `CLAUDE.md` rule count bumped 11 → 12 with `minimal-fix-scope` added to the list; `README.md` rule count synced (the stale `9` corrected to `12`) and its rule list brought current (it had been missing `tool-preferences` and `ui-ux-design`).

## v1.5.10 (2026-05-26)

Adopted two behavioral principles from the external `multica-ai/andrej-karpathy-skills` CLAUDE.md, integrated to fit our existing rule set rather than copied wholesale.

**`rules/nextc-claude/practices.md` — new "Think Before Coding" section.** Sits between Research & Reuse and Workflow. Three always-on behaviors: surface competing interpretations instead of silently picking one, push back when a simpler path exists before writing the larger version, and name what's unclear rather than guessing. Cross-references `verify-before-claim.md` (facts about external APIs) and the `/clarify` skill (full interview) so it acts as the always-on floor beneath them without duplicating either.

**`nextc-ecc/skills/verification-loop/SKILL.md` — new "Define Success Criteria First" section.** Brings the goal-driven "define checkable criteria, then loop until met" spirit into the verification workflow, but deliberately strips the source's test-first mechanism and defers to `no-auto-testing.md` (run existing tests, never author new ones unless the user explicitly asks) — the one place the source directly conflicted with our rules.

Two of the source's four principles (Surgical Changes, Simplicity First) were evaluated and deliberately not adopted.

## v1.5.9 (2026-05-21)

New global UI/UX design rule, wired into every surface that does UI work.

**`rules/nextc-claude/ui-ux-design.md` (new, mandatory, all projects).** Six standardized design principles: (1) neutral color by default — never accent/vibrant color on borders, reserve high-salience color for the single most important element per screen; (2) glass/frost styles never use solid fills — low-opacity tint layered into the material only; (3) sans-serif by default, serif only on explicit command, never italic serif; (4) max 2 font families and 3 font sizes per screen (because each new size reads as a new font); (5) propose-before-execute as a SOFT gate — confirm in interactive sessions, proceed in `--auto`/team/autonomous runs; (6) whole-product consistency as a HARD rule that never relaxes in any mode — audit the entire product on every change, define each design decision once and reuse it, verify cross-screen consistency. The rules explicitly override conflicting `ui-ux-pro-max` output.

**Wired into the three UI surfaces** so the rule isn't passive text: `ui-ux-developer` agent (mandatory constraints callout atop Core Principles), and the Phase 3 (Design) sections of both `feature-dev` and `team-feature-dev` (the team variant frames #6 as the consistency guarantee parallel workers cannot relax). `CLAUDE.md` rule count bumped 10 → 11.

## v1.5.8 (2026-05-21)

Security hardening of the Flutter and Unity build pipelines so secrets can never be embedded into a shipped binary.

**Motivation — a real near-miss.** `/flutter-build` defaulted to "Use .env: yes if .env exists" and fed that `.env` to `--dart-define-from-file`, which bakes every value into the client binary. A root `.env` holding a Supabase service-role key would have leaked into the app. Publishable (non-secret) config now lives in committed Dart constants, not `.env`, so the build must never consume `.env`.

**`/flutter-build` — removed the dangerous default.** Dropped `.env` auto-detection (Step 1) and the "Use .env: yes/no (default: yes)" prompt (Step 2). The replacement option is "Dart defines file: none / <non-secret config path> (default: none)". Added a "Secrets Guard (SECURITY)" subsection that hard-blocks secret-bearing files — `.env`, `.env.*`, `secrets.json`, `*.local.*`, `service-account*.json`, `*-service-account.json`, `*.pem`, `*.p12`, `*.keystore`, `*.jks` — from `--dart-define-from-file`, refusing the build if matched. Step 4a re-runs the guard on any supplied path. "Env file" relabeled to "Dart-define-from-file (non-secret)" across the confirm summary, both parallel-build agent prompts, and the whats-new field. `flutter-builder` agent mirrors all of this: a Phase 1 Secrets Guard, a Phase 3 note that the dart-define flag is empty unless a guard-cleared file was passed, relabeled buildlog fields, and a new SECURITY rule replacing the old ".env absolute path" rule.

**`/unity-build` — preventive secrets-in-bundle guard.** Unity has no `.env`/dart-define mechanism, but anything under `Assets/` (especially `Resources/` and `StreamingAssets/`) is packed verbatim into the APK/IPA and is trivially extractable. Added a pre-flight `find Assets -type f ...` scan (same secret patterns) to SKILL Step 4 and `unity-builder` Phase F1 that STOPs the build if a secret-bearing file would ship. Matching SECURITY lines added to both Rules sections.

This aligns the build pipelines with the global `safety.md` Rule 3 (secrets never embedded or committed).

## v1.5.7 (2026-05-20)

Two related changes that close gaps in how Claude Code leverages global preferences and design skills across projects.

**New global rule: `tool-preferences`.** Added `rules/nextc-claude/tool-preferences.md` — a table-based, extensible global rule that encodes preferred tools by use case. First entry: prefer **cloakbrowser** over Playwright / Puppeteer / Selenium for browser automation (scraping, headless testing, web interaction). Includes "How to apply" guidance (verify API via Context7 before use, surface tradeoffs before falling back, project `CLAUDE.md` can override per-project) and "Adding to this list" criteria so the table grows only with generalizable preferences. The rule is active globally via the existing `~/.claude/rules/nextc-claude` symlink — no `setup-rules.sh` re-run needed. `CLAUDE.md` rule count bumped from 9 to 10 with `tool-preferences` added to the "All projects" list.

**`/team-feature-dev` Phase 3 (Design) tightened to mandate design-skill leverage at the team-lead level.** Previously Phase 3 was a single-line cross-reference to `/feature-dev` ("Same as /feature-dev — check design.md and design assets"), which meant the team lead had to chase the reference to discover the `ui-ux-pro-max` recommendation. Now Phase 3 explicitly: (1) skips entirely for backend-only features; (2) runs a **mandatory design-skill availability check** (`ls -d ~/.claude/plugins/cache/*/ui-ux-pro-max*`) BEFORE `TeamCreate` fires; (3) documents three cases with concrete actions — skill installed + no `design.md` → invoke the skill first to generate `design.md`; skill installed + `design.md` exists → workers inherit the system via the injected `ui-ux-developer` persona; no skill + no `design.md` → surface to the user before launching the team rather than letting workers freelance visual decisions in parallel. Cross-references to `/feature-dev` Path D and the `ui-ux-developer` agent's "Design Skill Integration" section retained so design-system logic stays single-sourced.

## v1.5.6 (2026-05-18)

ASO pipeline absorbed the strategic-product-naming and smart-ASO-techniques playbooks via two new agents, two new skills, and reference wiring into the existing pipeline.

**`aso-naming` agent + `/aso-naming` skill.** Turns a product concept into ranked Title + Subtitle candidates using the Brand+Keyword formula, the 4 keyword angles (Category / Result / Niche / Anti-category), the safe-vs-risky table, collision + word-of-mouth checks, and a 12-point scoring rubric. Three modes: `explore` (new product), `validate` (score an existing candidate), `rename` (with migration-cost analysis). Standalone via `/aso-naming`, auto-offered from `/aso-pipeline build` when the brief's title is provisional, and recommended from `/product-explore` as a post-proposal handoff when the working name is provisional.

**`aso-edge-tactics` agent + `/aso-edge-tactics` skill.** Audits an app against the 8 highest-leverage moves and the 2025–2026 algorithm shifts from `smart-aso-techniques.md`. Distinguishes three gap classes: metadata (closable in-pipeline), engineering (Core Spotlight + applinks — need dev tickets), and operational (reactive ASO reflex, editorial pitching cadence). Three modes: `eight-moves` (default fast audit), `algorithm-shifts` (quarterly re-eval), `full` (extended tactics). Wired into `aso-director` as a Phase 9 synthesis step that auto-runs after collision on every `/aso-pipeline run` and appends a `## Edge Tactics Gap` section to `changes.md`; also invoked by `/aso-pipeline audit` as a lens alongside `aso-skills:aso-audit`.

**Reference wiring across existing ASO agents.** `aso-metadata`, `aso-keyword-research`, `aso-localization`, `aso-creative`, `aso-tracking`, and `aso-director` each gained a "Reference Material" block citing the relevant sections of `specs/aso-pipeline/strategic-product-naming.md` and `specs/aso-pipeline/smart-aso-techniques.md`. Examples: `aso-localization` now points at the §Part 3 cross-localization 10x exploit (en-GB primary + en-US/en-AU/en-CA + es-MX stack); `aso-keyword-research` cites §1.1 hidden-field misspellings and §1.8 competitor-brand-terms gray area; `aso-creative` cites §2.3 screenshot OCR indexing and §1.7 preview-video first-3-seconds rules; `aso-tracking` cites §Part 2 algorithm shifts and §5.5 update cadence. No behavior change beyond the references — each agent's process remains as before, with named source-of-truth pointers.

**Note on spec distribution.** The two spec files live in `specs/aso-pipeline/` which is gitignored (`# Internal specs (not shipped with plugin)`). Each agent's body contains the framework distilled inline (operating procedure, 12-point rubric, 8 moves), so marketplace installs without local specs remain functional; the spec citations are pointers to the authoritative source for users who have the files locally.

## v1.5.5 (2026-05-18)

Team-worker spawn pattern refactored to eliminate a class of silent shutdown bug, plus design-skill integration for `ui-ux-developer`.

**Option C refactor of `/team-feature-dev`.** All team workers now spawn as `subagent_type: "general-purpose"` — never as a custom file-based subagent_type. Specialist personas are delivered by reading the agent's `.md` file body and injecting it into the worker prompt as instructions. This removes the implicit "team worker tools list must include `SendMessage` and `Task*`" contract that was undocumented, unenforced, and silently broke shutdown when violated. Two live `ui-ux-developer` workers (`trips-ui-eng`, `detail-ui-eng`) hung at shutdown because they had no `SendMessage` to reply `shutdown_approved`, forcing recovery via `TeamDelete`. The new pattern can't trip this trap because the worker's tools come from the `general-purpose` default, not the specialist agent's `tools:` frontmatter. Worker-type table at line 220 of `team-feature-dev/SKILL.md` gained a "Persona Injected" column; a new "Prompt composition rule" block documents `preamble + persona body + tasks`; a second spawn example shows the UI-worker variant; the Composability table entry for `ui-ux-developer` clarifies it's a persona, not a subagent_type.

**`ui-ux-developer` leverages installed design skills.** Added Core Principle 5 ("Leverage design skills when available") and a new "Design Skill Integration" section to `nextc-core/agents/ui-ux-developer.md`. The agent now checks for installed design skills (e.g. `ui-ux-pro-max`) at the start of its workflow and adapts: honor `design.md` as-is when it already incorporates the skill's guidance; surface back to the orchestrator with a concrete recommendation when `design.md` is missing or thin (rather than stopping cold); reference the skill's stack-specific component patterns when implementing for Flutter, React Native, SwiftUI, Next.js, Tailwind, shadcn/ui, etc. `/feature-dev` Phase 3 Path D ("no design.md") now offers `ui-ux-pro-max`-driven generation as the recommended first option when the skill is installed — three options instead of two. `/team-feature-dev` Phase 3 inherits this transitively.

**Defense in depth on `ui-ux-developer` tools list.** Added `SendMessage`, `TaskCreate`, `TaskList`, `TaskGet`, `TaskUpdate`. No longer load-bearing for team coordination after the option-C refactor above, but provides safety if the agent is ever spawned typed in some other path (e.g. solo `/feature-dev`).

## v1.5.4 (2026-05-15)

Two changes in `nextc-project-kickoff`, both targeting friction users hit on the first contact with a kickoff:

**Identity Gate — added to both `flutter-kickoff` and `unity-kickoff`.** Project name and bundle/package identifier are now collected via an explicit gate that runs FIRST in Phase 1b, in *every* mode (including `--auto`). The gate confirms the product name (derived from the proposal as a candidate, e.g. `Nestly`) and asks for the organization identifier (e.g. `acme`), then shows the derived package/bundle ID (`com.acme.nestly`) for approval. Previously this was buried vaguely in "Round 1: Identity" and skipped entirely by `--auto`. A new `--org <identifier>` flag was added to both skills so the org can be pre-supplied for truly non-interactive runs; mode tables updated from "zero questions" to "identity gate only". Rationale: a bundle ID cannot be guessed from a proposal, so asking for it even in autopilot is correct.

**Preflight plugin-cache path bug — fixed in 3 SKILL.md files.** `flutter-kickoff`, `unity-kickoff`, and `product-explore` all checked `~/.claude/plugins/cache/nextc-ecc/` to verify the `nextc-ecc` plugin was installed. That path is wrong: `nextc-ecc` is a plugin *within* the `nextc-claude` marketplace, so it actually lives at `~/.claude/plugins/cache/nextc-claude/nextc-ecc/<version>/`. The check therefore reported `nextc-ecc` as "missing" even when it was installed globally, producing spurious preflight failures. Replaced all 5 occurrences with a marketplace-agnostic, version-agnostic glob: `ls -d ~/.claude/plugins/cache/*/nextc-ecc/ 2>/dev/null`. The `aso-skills` / `pm-skills` / `marketingskills` checks in the same files were already correct — those are standalone top-level marketplaces, not nested plugins.

## v1.5.3 (2026-05-14)

Tightening pass on `rules/nextc-claude/safety.md` — two rules sharpened after recent production-leak failure modes.

**Rule 1 (Debug Logging) now mandates production exclusion**, not just "production-unsafe alternatives are bad." Heading renamed to "Debug Logging is MANDATORY (and MUST be excluded from production)." Every debug log must be compiled out, stripped, or gated behind a build-mode flag the compiler can fold away in release — a log that "happens to be quiet" because nobody's reading the console is not excluded; it must be unreachable. New bullet enumerates the canonical strip mechanisms per language (`kDebugMode`, `NODE_ENV !== 'production'`, `#if DEBUG`, `NDEBUG`, build-tag, etc.). New NEVER bullet against bare `print` / `console.log` / `debugPrint` / `println!` / `System.out.println` reachable in release.

**Rule 3 (Secret Management) expanded for storage options and git hygiene.** Storage list now includes a gitignored local-file option (`.env`, `secrets.json`, `*.local.*`) alongside env vars and secret managers (1Password, AWS Secrets Manager, GCP Secret Manager, Doppler, Vault) — `secrets.json` is a common Flutter/mobile pattern and was previously excluded. New NEVER bullet against committing secrets to git: must `.gitignore` `.env`, `secrets.json`, `*.local.*`, `*.pem`, `*.p12`, `*.keystore`, service-account JSON before the first commit touches them; verify with `git check-ignore` / `git ls-files`; rotate immediately if a secret was ever committed (even briefly) since `git rm` does not erase history. Startup-validation bullet sharpened to fail-fast on missing secrets rather than silent-fallback.

## v1.5.2 (2026-05-13)

Two doc/policy changes, both triggered by failure modes seen this session.

**Sandbox preamble added to both build skills** (`nextc-flutter/skills/flutter-build/SKILL.md` and `nextc-unity/skills/unity-build/SKILL.md`). When Claude Code is running in its default sandbox, the iOS toolchain (`xcodebuild`, CocoaPods, signing, DerivedData, keychain access) needs write access to paths the sandbox blocks — symptoms include `read only`, `permission denied`, `licensing mutex`, and `Operation not permitted` log lines, plus silent hangs at signing/provisioning. Previously Claude would try to work around these restrictions; the new preamble blocks at the top of each skill instruct Claude to prompt the user to disable the sandbox (via `/sandbox` or by re-running the skill unsandboxed) before iOS builds begin. Android also benefits when Gradle reaches outside the allow-list; for Unity, the same preamble retains the existing main-thread-only invocation note (`Library/`, `~/Library/Unity/Licenses/`, `Temp/` writes are sandbox-incompatible). Unsandboxing is simpler and more reliable than whitelisting every path the iOS build touches.

**Team orchestration enforcement hardened in `rules/nextc-claude/agents.md`.** `TeamCreate` + `Agent(team_name=...)` is now mandatory whenever work is framed as a team — any skill/command whose name contains "team", any user prompt asking for "a team", "parallel agents that coordinate", "watch them work", or any orchestration where the visible tmux panes are part of what's being requested. The tmux-pane visualization is treated as a first-class feature, not a nice-to-have. Silent downgrades to parallel `Agent()` calls are forbidden — if Claude thinks parallel `Agent()` is cleaner, it must surface the tradeoff and ask before downgrading. Section renamed from "Agent Teams (Experimental)" to "Agent Teams" since the constraint is firm. Triggered by a failure mode where Claude silently substituted parallel `Agent()` for a team skill invocation because the workers happened to be independent — losing the tmux visualization the user actually wanted.

## v1.5.1 (2026-05-09)

Patch fix to `nextc-flutter/skills/flutter-l10n-translate/SKILL.md` covering two reasoning-model regressions caught in production. (1) The generated `scripts/flutter_translate.py` previously hardcoded `temperature=0.3`, which causes the default `gpt-5-mini` (and `gpt-5`) to fail with `400 BadRequestError: Unsupported value: 'temperature' does not support 0.3 with this model. Only the default (1) value is supported.` Spec now requires guarding the parameter with `if not model.startswith("gpt-5"): kwargs["temperature"] = 0.3` — gpt-5 family omits temperature entirely; sampling models (`gpt-4o-mini`, etc.) keep `0.3` for consistent translations. (2) The translation system prompt now uses an explicit two-pass workflow (PASS 1 generates a draft per string, PASS 2 silently re-reviews against 6 named criteria — native-sounding tone, glossary term consistency, ICU/placeholder integrity, mobile screen length fit, cross-batch consistency, no translator artifacts), replacing the previous single-pass prompt that ended with a soft "SELF-CHECK" reminder. Explicit two-pass naming steers reasoning models like gpt-5-mini to actually re-review before committing output. Both fixes validated in the open_journal project. Existing scripts auto-regenerate on the next `/flutter-l10n translate` invocation since Step 1's spec verification triggers re-generation.

## v1.5.0 (2026-05-09)

Comprehensive 3-pass quality audit of every skill, agent, rule, and hook in the marketplace against Anthropic's May 2026 skill-creator best practices and the canonical Claude Code skills/agents/hooks specs at `code.claude.com`. Net result: tighter triggers, less imperative noise, ~1,300 lines moved out of always-loaded context into on-demand `references/`, and 4 redundant memory files pruned.

- **Pass 1 — skills (37 audited, 26 modified):** 20 skills got new `when_to_use` field with quoted user trigger phrases (combat undertriggering per skill-creator's "pushy descriptions" guidance — descriptions previously stated WHAT skills did but lacked WHEN). 17 skills got `allowed-tools` whitelists (mostly under `nextc-ecc`). 4 side-effect skills got `disable-model-invocation: true` so Claude can't auto-fire them — `flutter-build`, `unity-build`, `save-session`, `opensource-pipeline` (each creates a tagged release commit, writes session state, or forks repos). `MUST/ALWAYS/NEVER` density reduced 51 → 12 across 6 skills via theory-of-mind reframing — `team-feature-dev` 11 → 3, `feature-dev` 9 → 4, `bug-fix` 9 → 3, `clarify` 7 → 0, `cleanup` 8 → 0, `flutter-l10n-translate` 7 → 2 (with the imperatives inside the embedded ChatGPT system prompt left untouched since they target the downstream translator). New `evals/evals.json` files created for the 6 highest-traffic skills (`feature-dev`, `bug-fix`, `cleanup`, `clarify`, `team-feature-dev`, `product-explore`) — 12 trigger queries each (6 should-trigger + 6 near-miss negatives) for skill-creator's `run_loop.py` description optimization. `team-feature-dev` SKILL.md split via `references/`: `worker-preamble.md` (57 lines) + `lead-conduct.md` (47 lines) — body now 429 lines, under the 500-line skill-creator soft limit.
- **Pass 2 — agents (47 audited, 12 modified):** 5 agent bodies extracted to `references/` (~1,300 lines moved out of always-loaded context). `flutter-l10n-agent` 329 → 114 lines (text-principles style guide moved to `nextc-flutter/references/l10n-text-principles.md`, 221 lines; CRITICAL markers reduced 6 → 2). `flutter-doc-seeder` 530 → 210, `unity-doc-seeder` 605 → 278 (architecture template content moved to dedicated reference files). `unity-scaffolder` 572 → 237 (YAML/JSON templates for ProjectSettings, asmdefs, gitignore, gitattributes, editorconfig, vscode settings, Makefile moved out). `product-explorer` 552 → 458 (Fast/Update/Branch/Deep-Dive/Export-Pitch mode instructions moved to `references/product-explorer-modes.md`). `flutter-builder` Rules NEVERs cut 10 → 4 and `unity-builder` 13 → 7 (kept push/source-modify/sed/parallel-Unity safety guards; removed style/structure NEVERs already enforced by procedural steps). `code-reviewer` description had heavy-handed "MUST BE USED" replaced with PROACTIVELY trigger and quoted user phrases. `planner` description had stale "Automatically activated for planning tasks" (not a real Claude Code mechanism) replaced with concrete signal phrases. `architect.md` had a stale "Project-Specific Architecture (Example)" section with Next.js/Supabase/Redis/Stripe boilerplate from a prior project deleted (violated the project-agnostic golden rule). All 9 ASO specialist agents and 2 opensource agents got "Spawned by X — not invoked directly" attribution so the main thread doesn't accidentally invoke pipeline-only agents. All 9 `ie-*` agents normalized YAML `tools:` format from comma-separated string to YAML list for consistency.
- **Pass 3 — hooks, rules, infrastructure (15 fixes):** `nextc-ecc/hooks/scripts/suggest-compact.js` had a FAIL-severity bug — the script never read stdin and never wrote stdout, so downstream PreToolUse hooks and the tool itself received empty input. Rewritten with proper stdin/stdout passthrough plus `module.exports = { run }` for testability. `block-no-verify@1.1.2 → @1.1.5` (3 patch releases of detection coverage). Matcher order standardized between the two `Write|Edit` hooks. `suggest-compact` description updated to honestly say "after every N tool calls" rather than the aspirational "at logical task boundaries" (the implementation is a counter, not boundary-aware). 5 rule files trimmed (~155 lines saved per session): `agents.md` 124 → 69 (Model+Effort 47-row roster + Team Worker 6-row table moved to `references/agents-roster.md`), `safety.md` 81 → 64 (9-language logging table reduced to 2-row Dart/TS inline excerpt; the other 7 languages + 11-row error-translations table moved to `references/safety-reference.md`), `code-comments.md` 107 → 69 (all 6 fenced example blocks moved to `references/comment-tags.md`; "Never write" bullet list compressed 7 → 4 items), `verify-before-claim.md` 113 → 94 (cut "Failure Mode" 5-bullet motivation block, redundant "known stack is not a skip condition" paragraph, the cross-doc Context7 quote, framing prose around the Self-Check blockquote — preserved every operative trigger, tag format, and enforcement point), `no-auto-testing.md` 11 → 4 (dropped redundant 4-bullet "this includes" expansion). All 10 `references/` files (3 in `rules/nextc-claude/references/`, 7 in skill/agent-side `references/`) got `> Owner: <path>` headers for sync hygiene.
- **Domain `paths:` scoping:** Added `paths:` glob to 9 skills that operate on existing project files — `flutter-build`, `unity-build`, all 7 `flutter-l10n-*`. Pubspec.yaml + lib/Dart globs for Flutter; Assets/ + ProjectSettings/ + Packages/manifest.json for Unity; ARB-specific narrowing for the l10n-tail skills. Skills only auto-load in matching repos now; direct `/<skill-name>` invocation still works everywhere. Skipped `flutter-kickoff` and `unity-kickoff` since they create the project (file presence isn't a precondition).
- **`/skill-audit` skill (new):** `nextc-claude-toolbox/skills/skill-audit/SKILL.md` with 4 new check IDs in `validate.js` audit-mode (`--audit` flag): **S09** flags missing `when_to_use` and missing inline trigger phrases, **S10** flags > 5 MUST/ALWAYS/NEVER occurrences, **S11** flags missing `evals/evals.json` for high-traffic skills, **S12** flags `description + when_to_use` combined exceeding the canonical 1,536-character cap. Caught 6 issues during the audit; fixed 5 (the remaining is `unity-build`'s 10 MUSTs which are real Unity safety constraints, intentionally retained). `update-docs` description tightened with explicit `when_to_use` triggers as a side-effect.
- **`schema.js` synced to 2026-05-08:** added two newly-recognized SKILL.md frontmatter fields (`when_to_use` for trigger phrases, counts toward 1,536-char cap with `description`; `arguments` for named positional argument substitution). Without this fix `/validate` was emitting 21 false-positive `Unknown frontmatter field: "when_to_use"` warnings. Final `/validate --all` after the audit: **205 PASS, 0 WARN, 0 FAIL**.
- **Pre-commit hook armed:** `.githooks/pre-commit` runs `validate.js --root .` and blocks commits with WARN/FAIL findings if any staged file matches `SKILL.md`, agent `.md`, `hooks.json`, `schema.js`, `validate.js`, or plugin manifests. Bypassable with `SKIP_VALIDATE=1` for one-offs. `setup-rules.sh` now configures `core.hooksPath` to `.githooks` automatically alongside the rules symlink.
- **Memory & user-settings hygiene (outside the repo):** 4 of 5 user-memory files in `~/.claude/projects/.../memory/` were redundant with rules that load every session — deleted; only the project-context memory survives. `~/.claude/settings.json` got `SLASH_COMMAND_TOOL_CHAR_BUDGET=20000` (canonical Anthropic env var, ~2.5x the default fallback) — restores 21 skill descriptions that were getting truncated at session start. Added `pluginConfigs.skillOverrides` block covering 18 skills across 3 third-party marketplaces that overlap with `nextc-aso`, `ui-ux-pro-max`, `nextc-product`, and `nextc-core:team-feature-dev`.
- **Verification-rule correction-cascade applied mid-stream.** Initial audit framed missing `user-invocable: true` as CRITICAL on 13 skills — actually, the canonical default is `user-invocable: true` (omitting the field is fine), so adding it explicitly is cosmetic. Severity downgraded; field not added. Initial advice to add `"skillListingBudgetFraction": 0.02` to `~/.claude/settings.json` was inferred from the harness's own warning text — the canonical Anthropic-documented mechanism is the `SLASH_COMMAND_TOOL_CHAR_BUDGET` env var. Both routes documented in CHANGELOG; the env var route is what landed in settings.

## v1.4.8 (2026-05-08)

- **New `/idea-explore` skill in `nextc-product`** — multi-framework idea analysis pipeline, complementary to `/product-explore` (proposal pipeline vs. multi-lens analysis). Spawns 8 strategic-framework analysts in parallel — `ie-jtbd` (Jobs-to-be-Done), `ie-ost` (Opportunity Solution Tree, Teresa Torres), `ie-morphological` (Zwicky Box), `ie-assumption-reversal`, `ie-blue-ocean` (Strategy Canvas + ERRC), `ie-wardley` (Wardley Mapping), `ie-seven-powers` (Hamilton Helmer), `ie-mom-test` (Rob Fitzpatrick / Steve Blank) — then a synthesizer `ie-team-lead` integrates the 8 outputs into a single convergence/divergence report at `docs/idea-explorations/<slug>.md`. Skill enforces single-message 8-Agent parallel invocation (sequential fan-out is explicitly called out as a failure mode). Analysts pinned to `sonnet/high` with `Read, Grep, Glob` only; only `ie-team-lead` (`opus/xhigh`) gets `Write/Edit/Bash` so it can create the parent directory and write the report. Free-form input — `problem` required, `product` optional — and supports problem-only analysis (analysts shift to opportunity-space framing when no product is provided). Output schema is rigid across analysts (TL;DR, framework-specific analysis, Insights, Critical Questions, Risks, Next Steps, Confidence) so the team-lead can synthesize without re-parsing prose. `agents.md` Model+Effort Assignments table updated for the 9 new agents. `CLAUDE.md` and `README.md` plugin tables updated for the new `nextc-product` count (`1 skill, 5 agents` → `2 skills, 14 agents`).
- **`.claude/settings.json` allowlist additions** — `Bash(grep *)`, `Bash(gh search *)`, `Bash(go vet *)` so common scoping/research commands stop prompting in this repo.

## v1.4.7 (2026-05-04)

- **`/flutter-l10n-translate` default model bumped `gpt-4o-mini` → `gpt-5-mini`**, with the `--model` override example also bumped from `gpt-4o` to `gpt-5`. The skill spec at `nextc-flutter/skills/flutter-l10n-translate/SKILL.md` is the authoritative source for the translation script generated into projects, so future runs will default to the newer model. Override flag still works the same way (`--model=<name>`); existing projects re-running the skill will pick up the new default automatically.

## v1.4.6 (2026-04-30)

- **`verify-before-claim.md` hardened at the draft-time layer.** The rule already targeted *"do I need to verify before claiming?"* — but had no answer for *"what if I think I already did?"* Five new sections close that gap. (1) **Red-Flag Phrase Scan** — eight specific hedges the model must scan its own draft for before sending ("should work", "should be fine", "I'm pretty sure", "I believe", "if I remember correctly", "from what I recall", "typically/usually" when describing a specific API, "as expected"/"by default" when the config wasn't opened); each occurrence means *verify in-session or tag explicitly*. (2) **"I Don't Know" Is a Valid Answer** — explicitly blesses silence + a concrete next step ("would need to check X") over tagged-but-confident prose; length is not a substitute for verification. (3) **Verification must be in-session** — added as a leading paragraph to "How to Verify". A tool result in *this* conversation. Not a memory of having verified before, not "I checked the docs last week." (4) **Tag format** — three standardized forms (`(unverified — from memory)` / `(unverified — confirm before relying on this)` / `(unverified — would need to check X)`); the tag is part of the user-facing sentence, not a footnote, and "too important to tag" means "too important to leave unverified." (5) **Correction Cascade** — when the user corrects a factual claim, re-audit other claims on the same reasoning chain rather than patching only the one that got caught (one visible mistake usually means three or four invisible ones). Enforcement section now mandates the pre-send draft scan and the post-correction cascade as concrete steps. Rule grew 68 → 113 lines, still under the 200-line memory adherence threshold.

## v1.4.5 (2026-04-28)

- **New CRITICAL rule `verify-before-claim.md`** — closes the "I'm pretty sure" gap that lets stale training data slip into code even when an authoritative MCP (Appwrite, Supabase, Context7) is configured. Distinct from `practices.md` "Research & Reuse" by design: that rule scopes new work ("do I need a library?"), this one polices factual assertions ("am I about to call an API or cite a schema/version?"). Five mandatory verification triggers — service-specific MCP available; writing/asserting a specific API call, schema, or config; citing a version, deprecation, or breaking change; user names a service that needs code; inferring schema from filenames. One skip condition: every fact verifiable from local repo state alone. Verification order: service MCP → Context7 → local repo → web. Self-check at the point of any external claim: *"if I am wrong about this, will the code break?"* Enforcement points: Edit/Write must confirm verification ran; `code-reviewer` flags unverified API surface as CRITICAL.
- **`practices.md` "Research & Reuse" tightened** — removed the loophole carveout *"Skip searching for routine feature work, bug fixes, or simple UI changes in a known stack."* That exact wording was the autopilot path that let stale memory feel safe; "known stack" is the trap, not the safety net (Stripe ships breaking API versions; Supabase has changed `auth.users` shape across releases). Replaced with: skip only when every fact is verifiable from local repo state alone. Added a leading paragraph cross-referencing the new rule and clarifying the scope split. Context7 search-order entry rephrased from *"Skip if not a library/API question"* to *"Use even when you think you know the answer; training data may be stale,"* matching the Context7 MCP server's own posted instructions. `CLAUDE.md` rule count updated 8 → 9.

## v1.4.4 (2026-04-23)

- **Log ownership refactor.** `rules/nextc-claude/git-workflow.md` no longer duplicates the `CHANGELOG.md` and `docs/buildlog.md` rules — those now live in their actual owners. `CHANGELOG.md` (technical, comprehensive, root) guidance moved to `nextc-core/agents/doc-keeper.md` as a new numbered step alongside the pre-existing `docs/changelog.md` (user-facing) item; includes audience, Added/Changed/Fixed/Removed/Perf/Deprecated/Security grouping, and the `git log --stat` + `git show <hash>` completeness rule. `docs/buildlog.md` guidance was already fully in `flutter-builder` (Phase 5) and `unity-builder` (`Mode: whats-new`); added an explicit "Audience: end users" framing paragraph to both so the rule no longer relies on the removed central section. `git-workflow.md` Pre-Commit Check step 3 updated to point at `doc-keeper`; the 36-line "Changelog & Buildlog" section collapsed into a 3-line "Log Ownership" pointer block. Net effect: single source of truth per log, no drift risk between the rule file and the agents that do the work.

## v1.4.3 (2026-04-20)

- **`/product-explore` gains demand-probe and CEO-review layers** (adapted from [gstack](https://github.com/garrytan/gstack), MIT). Phase 1 now runs `/clarify` for requirements depth AND a stage-routed 6-question forcing probe (demand evidence, status-quo workaround cost, target-user specificity, narrowest wedge, observation surprise, future-fit) for product-market validation. Questions are routed by stage (pre-product / has-users / paying-customers / pure-infra) and asked one at a time with anti-sycophancy pushback ("that's interesting" / "both have merit" are banned — take a position, name the evidence that would change it). Phase 6 runs a CEO scope review on the drafted proposal: Premise Challenge → Dream State (3-column today/MVP/12-month table) → one of four scope modes (EXPANSION / SELECTIVE EXPANSION / HOLD SCOPE / REDUCTION) auto-detected and confirmed via `AskUserQuestion`. Every session now ends with "The Assignment" — one concrete real-world action with an observable success criterion. `/clarify` and `/feature-dev` intentionally untouched: product-level scope review belongs on proposals, not individual features.
- **`/flutter-build` and `/unity-build` buildlog generation hardened** after a live run wrote Build #9 dated 2 days in the future (session-context drift) and Build #10 missed 5 substantive commits (skill grabbed `git log -5` instead of the full range). Both skills now enforce an 8-step procedure end-to-end: (1) resolve tag via `git describe --tags --abbrev=0 --match 'build/*'` and date via `date +%Y-%m-%d`; refuse to proceed if any existing buildlog entry is future-dated or if last-tag date > today; (2) pull full `git log --oneline $last_tag..HEAD` — `head/tail/-5/-10/-20` are banned when a tag exists; (3) `--stat` reading surfaces files touched per commit so under-described commits (titled "cleanup" but touching user-facing files) don't escape the changelog; (4) vague-subject commits (matching `^(fix|chore|wip|cleanup|refactor|minor)`) get full `git show` diffs; (5) organize and rewrite in user-language; (6) `AskUserQuestion` review gate — Approve / Edit / Cancel — Cancel aborts the commit and tag (no persistent state); (7) write only on Approve; (8) post-write lint reverts via `git checkout --` if dates or fields are wrong. First-build fallback now reads `pubspec.yaml`/scenes instead of dumping `git log -20`.
- **`flutter-builder` gains `Mode: whats-new`** mirroring `unity-builder`'s pattern. `flutter-build` Step 4d (parallel-build path) now delegates to the agent instead of drafting inline — eliminating the duplicated-and-diverged logic that was the direct cause of Build #10's missed commits. `unity-build` Step 10 (commit + tag) gated on `STATUS: APPROVED` from Step 9; `CANCELLED` aborts the build bookkeeping (artifacts stay on disk for user re-run). Both builder agents add `AskUserQuestion` to their tools frontmatter.
- **Plugin polish.** `/validate` WARNs cleared: `product-explore` description trimmed under the 250-char advisory, `unity-build` SKILL.md trimmed 515 → 498 lines by collapsing redundant commit-message examples, compressing the Step 11 logs/timings block, and tightening the Step 3 note and Fallback section (no safety-critical rigor removed). Three skill descriptions (`verification-loop`, `team-builder`, `aside`) and five agent descriptions (`code-architect`, `code-explorer`, `code-simplifier`, `silent-failure-hunter`, `doc-keeper`) gained explicit "Use PROACTIVELY when..." triggers so Claude delegates to them more reliably. Validator now reports 182 PASS, 0 WARN, 0 FAIL.

## v1.4.2 (2026-04-17)

- **`/unity-build` hardened after first end-to-end run.** Nine fixes to the skill + `unity-builder` agent, all project-agnostic (no hardcoded team IDs, tool versions, or app names). Pre-flight now detects a running Unity Editor (via `pgrep`) and stale `Temp/UnityLockfile` before any build work — previously an open editor caused batch mode to connect to the license client and exit 0 without building (silent false success). Post-build verification asserts the artifact exists, has a fresh mtime (> skill start), and is > 10 MiB — exit code 0 alone is no longer the success bar.
- **iOS signing modernized.** Skill detects Xcode major version and defaults `method: release-testing` on Xcode 15+ (renamed from `ad-hoc`); `method` is now a Step 2 parameter (`release-testing` / `app-store-connect` / `debugging` / `enterprise`). `ExportOptions.plist` gains `teamID` (read from `appleDeveloperTeamID` in `ProjectSettings.asset`) and moves to `Builds/ExportOptions.plist` — outside `Builds/iOS/` which Unity wipes. `xcodebuild archive` + `-exportArchive` now pass `DEVELOPMENT_TEAM` + `-allowProvisioningUpdates` for non-interactive first-time signing. Builds abort in Step 3 if iOS is selected and team ID / Xcode is missing.
- **Sequential Unity, parallel post-Unity.** Previous `both` path raced Android + iOS Unity on `Library/` + `Temp/UnityLockfile`. New ordering: Unity iOS (exclusive) → parallel { Unity Android, `xcodebuild archive` + export on iOS project } → verification. Only `xcodebuild` (which doesn't touch `Library/`) runs concurrently with Unity.
- **Sandbox handling.** Unity + xcodebuild invocations now run from the skill's main thread, not sub-agents (sub-agents can't self-escalate sandbox for writes to `Library/` / `~/Library/Unity/Licenses/`). `unity-builder` restructured around three modes: `scaffold` (BuildScript.cs + .meta), `whats-new` (buildlog drafting), `full` (fallback pipeline). Removed the old "PARTIAL MODE" — sequential ordering makes it unnecessary. Failure diagnostics grep logs for `read only` / `licensing mutex` / `permission denied` and flag sandbox as root cause instead of recommending Unity reinstalls.
- **Commit-scope cleanup.** Unity re-serializes scenes/settings on every open. Skill now `git checkout`s every dirty file that isn't in the commit whitelist (`ProjectSettings.asset`, `docs/buildlog.md`, `Assets/Editor/BuildScript.cs`, `.meta`) before staging. The Step 3 confirmation explains this policy up front.
- **`BuildScript.cs` + `.meta` scaffold.** Script now reads `-appname` / `-buildVersion` / `-buildNumber` custom args and writes the versioned artifact path directly on Android — no `mv` rename step. `.meta` scaffolded alongside the `.cs` with a plugin-stable fixed GUID, so the next editor open doesn't create surprise dirty state.
- **Reporting + first-build handling.** Build report now shows artifact size, signing method + team ID (iOS), absolute log paths, and per-phase elapsed time. When no prior `build/*` tag exists, "What's new" switches to "Initial build" mode (short summary from top-level structure) instead of dumping raw `git log -20`.

## v1.4.1 (2026-04-17)

- **New `nextc-unity` plugin.** `/unity-build` skill + `unity-builder` agent (haiku, medium) for Unity 6.x projects on macOS. Interactive pipeline reads `ProjectSettings/ProjectSettings.asset` (productName, bundleVersion, AndroidBundleVersionCode, nested buildNumber.iPhone), bumps per-platform build numbers, invokes Unity Editor in batch mode via a scaffolded `Assets/Editor/BuildScript.cs`, runs the two-stage iOS build (Unity Xcode gen → `xcodebuild archive` → `-exportArchive` with a default `ExportOptions.plist`), renames artifacts to `{appname}_{version}_{build}.apk|ipa`, appends to `docs/buildlog.md`, and commits with tag `build/{version}+{max_build}`. Mirrors `/flutter-build` UX (single/both platforms, partial mode for parallel orchestration, same buildlog format, same commit/tag scheme). Install with `claude plugin install nextc-unity@nextc-claude --scope local`.
- `unity-builder` added to the agents rule model+effort table (haiku / medium).

## v1.4.0 (2026-04-17)

- **Per-agent effort tiers.** Rule `agents` renamed "Model + Effort Selection" and now requires BOTH `model:` and `effort:` in every agent's frontmatter. New tiers (`xhigh` / `high` / `medium`) with a never-`low` floor and a sophistication-downgrade rule. Resolution order documented as precedence (per-invocation override → frontmatter → session `/effort` → model default) so future Agent() tool-schema changes are absorbed automatically.
- **All 37 agents declare effort.** 3 opus agents at `xhigh` (planner, architect, product-collision-analyst), 24 sonnet agents at `high`, 10 agents at `medium` (doc-keeper, flutter-builder, flutter/unity scaffolders, flutter/unity doc-seeders, flutter-l10n-agent, opensource-forker/sanitizer/packager). Chore agents no longer overspend on `xhigh` sessions; planning agents no longer underspend on `medium` sessions.
- **`/validate` gains two content antipattern checks.** C01 flags hardcoded capability claims (`CANNOT`, `does not support`, `cannot be overridden`) that age poorly as Claude Code evolves. C02 flags prose telling Claude to retrieve online docs on a per-session basis — extra lookups cost tokens each run. Scanner strips fenced code blocks and inline backticks, and supports `<!-- validate:ignore -->` line and block markers for legitimate pattern documentation.
- **`/flutter-l10n-translate` prompt sharpened.** Persona upgraded to "native speaker who also localizes professionally", ≤ 1.5x length cap for mobile screens, stronger REPHRASE-when-literal guidance, terminology-consistency rule across batches, and a self-check block ("does this sound translated? would you ship this?"). Targets more idiomatic output and fewer calques.
- Validator `VALID_EFFORTS` now includes `xhigh` (was missing — caused false positives on opus agents).

## v1.3.8 (2026-04-15)

- Fix `/flutter-build` APK/IPA filename mismatch. Skill now extracts `name:` from `pubspec.yaml` and injects a canonical `App name` + `Target artifact name` into both parallel agent prompts, so Android and iOS produce matching `{appname}_{version}_{build}` stems. Agent spec adds a STOP-at-first-match resolution order and forbids Gradle `rootProject.name` / Xcode `PRODUCT_NAME` / folder names (those were the source of past `open_journal_` vs `openjournal_` divergence). Example tables now use `{appname}` placeholders so they can't be pasted as literals.

## v1.3.7 (2026-04-13)

- New rule `code-comments` — "your code is your docs" philosophy. No-comment default unless WHY is non-obvious, plus six mandatory tagged comment types for load-bearing code: `WORKAROUND`, `ASSUMPTION`, `ORDER`, `EXTERNAL`, `SECURITY`, `MAGIC`
- CLAUDE.md + README: updated rule count to 8, added `code-comments` to the project rules list

## v1.3.6 (2026-04-10)

- Rule `git-workflow`: added No Auto-Commit section — never commit unless user explicitly asks
- Rule `agents`: added Agent Teams section — use TeamCreate for 2+ coordinating workers
- Added release workflow to CLAUDE.md (bump versions, update RELEASELOG.md, commit)
- Created RELEASELOG.md with full version history
- README: added release log link

## v1.3.5 (2026-04-10)

- New `/unity-kickoff` skill — scaffolds production-grade Unity C# game projects from `docs/proposal.md`, mirroring `/flutter-kickoff`
- 3 new agents: `unity-kickoff-agent` (sonnet), `unity-scaffolder` (haiku), `unity-doc-seeder` (sonnet)
- Unity scaffolding: UPM manifest, ProjectSettings, assembly definitions, `.gitattributes` with LFS, Makefile
- 13-section `docs/architecture.md` blueprint for Unity games
- Both kickoff skills now ask where to create the project (`.`, subfolder, or custom path)
- Fixed `ProjectVersion.txt` — documents that `m_EditorVersionWithRevision` must not be written
- README: added plugin re-install note to update guide

## v1.3.4 (2026-04-09)

- Trimmed overlong skill descriptions exceeding 250-char listing limit

## v1.3.3 (2026-04-09)

- Reorganized handbooks — general AI tips first, Claude Code specifics after
- Translated Vietnamese handbooks to match reorganized EN structure
- Agentic-awareness rule now requires context block on every response

## v1.3.2 (2026-04-09)

- New `nextc-claude-toolbox` plugin with `/validate` skill — validates plugins against Claude Code specs
- `tool-awareness` hook — logs Agent and Skill invocations to stderr
- Per-project plugins now use `--scope local` (stores in gitignored `settings.local.json`)
- Git workflow rule enforces `.claude/settings.local.json` and `.claude/.mcp.json` in `.gitignore`

## v1.3.1 (2026-04-09)

- Install commands switched from `/plugin` to `claude plugin` CLI syntax
- Added update guide to README

## v1.2.2 (2026-04-07)

- Flutter build runs Android and iOS builds in parallel when "both" selected
- Added CHANGELOG.md with changelog rule enforcing updates before every commit

## v1.2.1 (2026-04-07)

- Switched changelog to date-based format

## v1.2.0 (2026-04-06)

- Rules overhaul: consolidated shared rules, removed Exa MCP dependency
- Agent responsibility shift: Flutter build/l10n rules moved into their respective agents
- Project-docs rule slimmed to "spawn doc-keeper" — full structure lives in the agent
- Renamed `nextc-workflow` to `nextc-core`

## v1.1.0 (2026-04-04)

- ASO pipeline rebuilt from scratch with 9 specialized agents and `aso-director` orchestrator
- 7 modes: full pipeline, score, express, audit, diff, build, per-phase
- Quality gates with concrete examples, infrastructure verification as hard gate

## v1.0.0 (2026-04-02)

- Marketplace architecture: monolithic plugin split into 5 independent plugins
- Agent decomposition: product-explore and flutter-kickoff split into orchestrators + specialists
- Templates replaced with architectural blueprints
- Model-selection rule enforcing cost-aware tier assignment
- Preflight dependency checks added to all skills

## v0.1.0 (2026-03-28)

- Initial release (as "dotclaude")
- Error handling rule with debug-safe logging and user-friendly messages
- Flutter l10n pipeline (5 steps: audit, harmonize, extract, translate, verify)
- Flutter build agent with version bumps and artifact renaming
- ASO pipeline v1 with 8 agents
- `setup-rules.sh` for symlinking shared rules
