# Plugin reference

What each plugin ships (skills with their arguments, agents, hooks and options), the repository layout, the optional dependencies, how the skills chain, and the shared rules. Install steps and the short overview are in the [README](../README.md); what Claude needs when working on this repo is in [CLAUDE.md](../CLAUDE.md). Update this file in the same change when a skill, agent, hook, option or rule changes.

## Structure

```
.claude-plugin/marketplace.json   — Marketplace manifest (16 plugins)
nextc-core/                       — Development workflows and the shared rules (11 skills, 2 agents, 2 hooks; scripts/ = autopilot launcher, ask-level.mjs, install-rules.mjs; options `ask_level`, `install_rules`)
nextc-product/                    — Product exploration and review against the memo's criteria (3 skills, 4 agents; scripts/ = evidence-check.mjs, review-check.mjs; evals/)
nextc-project-kickoff/            — Project scaffolding (2 skills, 1 agent; scripts/ = state, coverage, pub/UPM checks; evals/)
nextc-flutter/                    — Flutter build, l10n and visual proof (9 skills, 1 agent, 1 hook)
nextc-unity/                      — Unity build (1 skill)
nextc-aso/                        — ASO (3 skills, 3 agents; scripts/ = store lookup, limits, state; references/; evals/)
nextc-ecc/                        — Core agents + quality tools (15 skills, 7 agents, 4 hooks; evals/ for the planner, architect and code-reviewer)
nextc-claude-toolbox/             — Utility toolkit (4 skills; scripts/validate.js)
nextc-context/                    — Mod: the context row, Compact and Fresh start actions, handoff at act now (1 hooks module; `claude plugin test ./nextc-context`)
nextc-agents/                     — Mod: agents pane and summary row (1 hooks module; `claude plugin test ./nextc-agents`)
nextc-runs/                       — Mod: autopilot and project run monitors, build card, done notice (1 hooks module; `claude plugin test ./nextc-runs`)
nextc-board/                      — Mod: project pane and `#` task typeahead (1 hooks module; `claude plugin test ./nextc-board`)
nextc-critical/                   — Mod: critical-review check and follow-up (1 hooks module; `claude plugin test ./nextc-critical`)
nextc-turn/                       — Mod: used line, proof line and lesson offer under each answer (1 hooks module; `claude plugin test ./nextc-turn`)
nextc-replay/                     — Mod: replay of the last turn's edits, based on Apache-2.0 upstream code (1 hooks module; `claude plugin test ./nextc-replay`)
nextc-hud/                        — Retired tombstone of the old all-in-one mod (1 hooks module; `claude plugin test ./nextc-hud`)
.claude/skills/release/           — Project-local `/release` skill (this repo only; not shipped by any plugin): checks, bump, release log, commit, push, plugin update
scripts/bump-version.mjs          — Sets one version across the marketplace and every plugin manifest (release step; `--dry-run` lists the files); refuses a version that is not higher, or manifests whose versions are out of sync, unless `--force`
nextc-core/rules/nextc-claude/    — Shared rules (16 rules; shipped inside nextc-core, which installs them into ~/.claude/rules/nextc-claude at session start; `rules/` at the root is a link to this folder, so older paths still work; about 35.8 KB always loaded, skill-authoring only when editing skills/agents)
nextc-core/rules-references/      — Long-form rule references, installed into ~/.claude/nextc-claude-references and read on demand (`rules-references/` at the root is a link here) (kept out of ~/.claude/rules/ because every .md there loads); agents-roster.md is the validator's model/effort source
rules-evals/                      — Before/after behavioral evals for rule changes (`node rules-evals/run.mjs`, 28 cases) and propose/probe/select rule tuning (`tune.mjs`, lessons in `LESSONS.md`); both cost model calls, ask first
tests/                            — Tests for the repo's hook, launcher and plugin scripts (`node --test 'tests/*.test.mjs'`, no install, no model calls); kept outside the plugins so they don't ship. Covers: autopilot, the ask-level hook, the rules installer, the ecc hooks (block-no-verify, config-protection, pre-commit-quality, proof-gate, with a check that the gate's patterns match nextc-turn's), the mods' shared kit files (identical copies, no mod named, no import across plugins), nextc-flutter's upload-guard, setup-rules, the validator, the rule eval cases against the rule headings, kickoff scripts, evidence-check, review-check, the ASO scripts (store lookup, limits, state, App Store Connect), bump-version
settings/user-settings.json       — Default model and advisor (`model: opus`, `advisorModel: fable`), build allow rules, ask rules (destructive git/rm, push, sudo), deny rules (project secrets, signing keys anywhere, home-folder credentials, force pushes), auto mode exceptions; merged into ~/.claude/settings.json by setup-rules.sh
setup-rules.sh                    — For people working on this repo: links rules and references from the checkout into ~/.claude/ (live edits), which the plugin's installer then leaves alone; also merges settings/user-settings.json (allow/ask/deny, needs jq) and sets `model` and `advisorModel` once per machine where unset (recorded in ~/.claude/nextc-claude-setup.json so a later run never switches an advisor back on; `--skip-model` declines); `--check` reports drift and changes nothing; `--skip-git-hooks`; idempotent
```

Eval cases live in `<plugin>/evals/` and use invented products only. Cases built from real ideas go in `<plugin>/evals-local/`, which is gitignored (run with `claude plugin eval . --eval-dir evals-local`).

## Dependencies

| Dependency | Used By | What it gives |
|------------|---------|---------------|
| **nextc-ecc** | `nextc-core` (declared in its `plugin.json` `dependencies`, so it is enabled automatically) | planner, architect, code-reviewer, security-reviewer (agents) |
| **pm-skills** (6 sub-plugins) — optional | `nextc-product` | Optional accelerators for `/product-explore` (user-personas, market-sizing, competitor-analysis, job-stories, pre-mortem, beachhead-segment, product-vision, value-proposition, lean-canvas, positioning-ideas, identify-assumptions, brainstorm-experiments). Without them the pipeline runs on its own evidence scouts |
| **marketingskills** — optional | `nextc-product` | customer-research, same optional role |
| **aso-skills** — optional | `nextc-aso` | 27 ASO skills as optional accelerators; `/aso-pipeline` runs on live store data and its own scripts without them |
| **fastlane-ios-signing** (`setup-ios-signing.sh`, optional, not a plugin) | `nextc-project-kickoff` (`/flutter-kickoff` offers to run it after scaffolding; `--ios-signing <team>` runs it unasked), `nextc-flutter` (`/flutter-build` uses the `ios/fastlane/Fastfile` it writes) | Found via `$IOS_SIGNING_SETUP_SCRIPT`, `~/.fastlane-nextc/setup-ios-signing.sh` or `PATH`; otherwise the kickoff asks for the path or skips. Its config lives in `~/.fastlane-nextc/config/teams.json` (`$IOS_SIGNING_CONFIG`) |
| **dart-flutter** (official, optional) | `nextc-project-kickoff` (`/flutter-kickoff` offers it) | Dart/Flutter MCP server (analyzer, tests, runtime inspection), Flutter skills, a11y agent. Install: `claude plugin marketplace add flutter/agent-plugins` then `claude plugin install dart-flutter@dart-flutter` (source: docs.flutter.dev/ai/get-started) |

No plugin declares a minimum Claude Code version (`engines`) except the mods (`nextc-context`, `nextc-agents`, `nextc-runs`, `nextc-board`, `nextc-critical`, `nextc-turn`, `nextc-replay`) and the retired `nextc-hud`, which need 2.1.323 or later. `nextc-core`'s `ask_level` option uses a fixed list of choices, which needs Claude Code 2.1.271 or later to load.

## Plugins

### nextc-core

| Skill | Command | Purpose |
|-------|---------|---------|
| clarify | `/clarify` | Socratic interview: vague idea to clear spec |
| feature-dev | `/feature-dev [--quick]` | Full feature pipeline: plan, implement, review, cleanup, docs |
| team-feature-dev | `/team-feature-dev` | Team-orchestrated parallel feature dev |
| bug-fix | `/bug-fix` | Evidence-driven bug investigation and fix |
| cleanup | `/cleanup [paths] [--review]` | Deletion-first code cleanup |
| update-docs | `/update-docs` | Sync docs with codebase state |
| blueprint | `/blueprint` | Cold-start-executable, multi-PR/multi-session construction plan (the layer above `/feature-dev`). Adapted from affaan-m/ecc. |
| finishing-branch | `/finishing-branch` | Structured merge / PR / keep / discard menu with safe worktree cleanup. Adapted from obra/Superpowers. |
| design-implementation | (not user-invocable) | Design rules for building screens from design assets and `docs/design.md`: strict for core screens, creative within the design system for the rest. Loaded by `/feature-dev`'s screen workers and pasted into `/team-feature-dev` worker prompts. |
| interface-polish | `/interface-polish` | Concrete web/CSS polish recipes (radius, type, motion, hit areas). Adapted from affaan-m/ecc; governed by the ui-ux-design rule. |
| autopilot | `/autopilot` | Run an approved plan unattended: `plan` mode gets one approval and prints the launch command; the user starts `scripts/autopilot-run.mjs` (or asks Claude to launch it in the background), which runs bypass-permissions in a local clone inside the OS sandbox plus a guard hook, never pushes or uploads to stores, and ends with `report.md` (every question, answer and decision). The budget covers the whole run and is required; the decider is capped at 30 calls per run; workers run in the foreground. Launcher commands: `status`, `estimate`, `sandbox-check`, `relocate`, `clean`. |

Agents: `doc-keeper` (sonnet), `autopilot-decider` (fable, answers an autopilot run's questions)

Option `ask_level` (in `/config`): `normal` (default) or `less`. It sets how much Claude asks, as the "Approvals and Heavy Commands" rule defines it:

| Situation | `normal` | `less` |
|---|---|---|
| A check would need a heavy process nobody asked for | Ask once; tag the claim if declined | Do not ask, do not run it; tag the claim |
| A request can be read two ways that lead to different work | Ask first | Pick the sensible reading and say which |
| A real product or design choice | Ask when it comes up | One question for the whole task; keep working meanwhile |
| A failed store upload in an invoked build skill, once diagnosed | Ask before the retry | Retry without asking |

Option `install_rules` (on by default) and its hook (`scripts/install-rules.mjs`, at `SessionStart` with the `startup` matcher, so on a fresh start only, not on a resume, `/clear` or compaction): copies the rules and references this plugin ships into `~/.claude/rules/nextc-claude` and `~/.claude/nextc-claude-references`, and refreshes them when the plugin updates. Nobody links rules by hand any more. It writes a record of what it installed, never overwrites a file the person edited (and names it once), removes a rule it installed that is no longer shipped, leaves a folder linked to a checkout alone, and does not put an older copy's rules over a newer copy's. Rules go under the config dir (`CLAUDE_CONFIG_DIR` respected); references always go under `~/.claude`, the path the rules cite. Claude Code reads the rules folder before the hook runs, so newly written rules load by themselves only from the next session; for the session that wrote them the hook adds a note to the context asking Claude to read those files first (rules with `paths:` are left out), and a one-line message tells the person.

Hook (`hooks/hooks.json`, `scripts/ask-level.mjs`): at `SessionStart` and `SubagentStart` it adds the line `nextc ask level: less` to the context when the option is `less`, and nothing at `normal`. The rule file reads that line, so the option only has an effect where the rules are installed (the `install_rules` option, on by default, or `setup-rules.sh` for a checkout). A standing "don't ask" in a prompt makes one task behave as `less` at either level.

### nextc-product

| Skill | Command | Purpose |
|-------|---------|---------|
| product-explore | `/product-explore [idea] [--fast \| --update [what you learned]] [--topic "x"] [--auto]` | Idea to a ~1,500-word decision memo at `docs/proposal.md`: a recommendation label (BUILD / VALIDATE FIRST / PIVOT / DO NOT BUILD), the rejected alternative, the one mechanism, experiments with threshold + denominator, kill criteria, "Scope if we build", what we do not know, plus a generated appendix. Runs in the main session with one intake and at most one checkpoint; the founder's assets, users, numbers and kill conditions count as evidence. Evidence is JSONL records (claim, verbatim quote, url, dates) checked by `scripts/evidence-check.mjs`; up to 25 decision-bearing claims are challenged by independent refuters (skipped with `--fast`). `--update` re-runs with what you learned; `--topic` goes deeper on one question. |
| idea-explore | `/idea-explore [question or idea] [--slug name] [--auto]` | Evidence pack first, then 3-5 analysis lenses chosen by fit (the others skipped with a stated reason), then a ~1,200-word synthesis weighted by evidence at `docs/idea-explorations/<slug>.md`. Its evidence can be imported into `/product-explore`. |
| product-review | `/product-review [--memo docs/proposal.md] [--as-of YYYY-MM-DD] [--data-dir <dir>] [--auto]` | Checks a shipped product against the experiment thresholds and kill criteria in its `/product-explore` memo. Each criterion is reported as met, missed, too early or unmeasured, with its numerator, denominator, window and the id of the recorded measurement; then the memo's own `if_missed` / `if_met` rules say what follows (a missed kill criterion wins; anything too early, unmeasured or drafted without confirmation gives "No conclusion yet"). `scripts/review-check.mjs` computes every number and verdict (Wilson 95% interval for a proportion; a count or a rating waits for its planned sample, minimum sample or date, so nothing is called from one early reading) and prints the report's table and conclusion, which `report-check` requires word for word. `record` keeps three numbers and a short plain-text window, refuses user ids, emails and key-like strings, and takes a BigQuery number only with the hash of a query the run rendered. Sources in v1: BigQuery (GA4 or Firebase export) through the session's connector with validated SQL templates and a dry run checked against a bytes cap, the public App Store rating, and founder-reported numbers (always labelled). It needs no key, and each query asks for permission. It reads the memo's `criteria` block (which `/product-explore` now writes), or drafts criteria from the tables of an older memo; a draft blocks any conclusion until the founder confirms it. Writes `docs/product-review/<date>/report.md`; never changes the memo. A stop or pivot conclusion gets one independent check by `product-collision-analyst`. |

Agents: `evidence-scout` (sonnet), `claim-refuter` (sonnet), `lens-analyst` (sonnet), `product-collision-analyst` (fable, opus fallback; independent critic of the memo). `pm-skills` and `marketingskills` skills are optional accelerators.

### nextc-project-kickoff

| Skill | Command | Purpose |
|-------|---------|---------|
| flutter-kickoff | `/flutter-kickoff [--auto] [--proposal path] [--dir path] [--org id] [--docs-only] [--stop-after step] [--ios-signing team]` | Proposal (or a description) to a scaffolded Flutter project whose `docs/architecture.md` and `docs/tasks.md` are specific to the product. Runs in the main session with one batched intake. Uses `flutter create` and unpinned `flutter pub add`, then `pub-check.mjs` confirms each package exists and is maintained. |
| unity-kickoff | `/unity-kickoff [--auto] [--proposal path] [--dir path] [--org id] [--editor version] [--docs-only] [--stop-after step]` | Proposal to a Unity C# project (text files only; package versions resolved per installed editor by `upm-check.mjs`; an optional batch-mode editor step stamps the bundle id). |

Both write `.kickoff/state.json` (script-written, resumable) and a proposal extract with feature ids; `coverage-check.mjs` fails when a feature id, entity or integration is missing from the architecture/tasks, a task lacks a Verify line, or a link is broken. They read both the decision-memo format and the older long proposal format.

Agents: `kickoff-doc-writer` (sonnet)

### nextc-flutter

| Skill | Command | Purpose |
|-------|---------|---------|
| flutter-build | `/flutter-build` | Build APK/AAB/IPA/TestFlight with a version bump, release notes drafted from git history and a buildlog entry. One batched question up front (platforms, iOS lane, APK/AAB, release notes), then nothing unless something fails; arguments can skip it. |
| flutter-l10n | `/flutter-l10n` | Full l10n pipeline |
| flutter-l10n-audit | `/flutter-l10n-audit` | Scan for hardcoded strings |
| flutter-l10n-harmonize | `/flutter-l10n-harmonize` | Cross-string consistency |
| flutter-l10n-extract | `/flutter-l10n-extract` | Extract to ARB files |
| flutter-l10n-translate | `/flutter-l10n-translate [--locale=ja] [--all] [--force] [--dry-run] [--api]` | Translate in Claude by default (one `flutter-l10n-agent` per locale for `--all`); `--api` uses the optional OpenAI script (key from `OPENAI_API_KEY` only) |
| flutter-l10n-verify | `/flutter-l10n-verify` | Post-translation verification |
| flutter-l10n-status | `/flutter-l10n-status` | Coverage dashboard |
| flutter-visual-proof | `/flutter-visual-proof [screen-id ...] [--locales en,de] [--scales 1.0,1.5] [--dark] [--size 390x844] [--all]` | Renders the screens a change touched to PNG with `flutter test` (the app's real fonts, icons, themes and locales), with no simulator, so Claude can look at the images, compare them with `docs/design.md`, and catch text overflow per locale and text scale. Adds a render harness and a screen registry under `tool/visual/` on first use (committed; it asserts nothing, so it is not a test suite); images go to the gitignored `build/visual/`, with the previous run kept for before and after. Model-invocable. |

Agents: `flutter-l10n-agent` (sonnet, one translator per locale for `/flutter-l10n-translate --all`)

`/flutter-build` runs the Android build itself as a background command while it builds iOS.

Hook: `upload-guard` (PreToolUse on `*fastlane*`) denies re-uploading a build number the buildlog already records as uploaded, and upload lanes run outside the project root, `ios/` or `android/`. It fails open and is skipped inside autopilot runs.

### nextc-unity

| Skill | Command | Purpose |
|-------|---------|---------|
| unity-build | `/unity-build` | Build Unity APK/IPA/TestFlight (macOS, Unity 6.x) with the same one-question intake, release notes from git history, version bump and buildlog entry. Reverts only three known noise files and only when clean before the build; a failed build is not committed or tagged. |

No agents: `/unity-build` copies `BuildScript.cs` and its `.meta` from its own `references/templates/` only when `BuildScript.cs` is absent, so an existing script is never touched.

### nextc-aso

| Skill | Command | Purpose |
|-------|---------|---------|
| aso-pipeline | `/aso-pipeline [run\|audit\|express\|status] [--auto] [intake answers]` | Store optimization for one app, built from live App Store data (iTunes Search/Lookup) with source and retrieval date on every fact. `run` (default) is the full proposal, `audit` a read-only scorecard of the live listing, `express` keywords + metadata for one locale, `status` shows the state file. Runs in the main session with one intake and one checkpoint. Metadata is checked by `limits-check.mjs` against `scripts/limits.json` (each limit with its official source and check date); optional read-only App Store Connect and Google Play Developer API scripts read your own listing and reviews, with the key given as a path or env-var name at run time and never stored. Outputs `report.md`, `metadata/<locale>.json`, `keywords.csv`, optional plans. |
| aso-naming | `/aso-naming [concept] \| --validate <name> \| --rename <current-name> \| --from-proposal [--countries us,gb] [--out path] [--auto]` | Ranked, collision-checked app name and subtitle candidates; the collision table comes from dated store searches. |
| aso-edge-tactics | `/aso-edge-tactics [eight-moves\|full] [app=<id>] [countries=us] [--auto]` | Audit an app's live store presence against the high-leverage ASO moves. |

References (shipped with the plugin, in `nextc-aso/references/`; read via `${CLAUDE_PLUGIN_ROOT}/references/`). `specs/` is gitignored working material and nothing shipped may read from it:
- `strategic-product-naming.md` — naming framework; powers `aso-naming`.
- `smart-aso-techniques.md` — advanced ASO playbook (dated heuristics); powers `aso-edge-tactics`.

Agents: `aso-observer` (sonnet, collects store observations), `aso-specialist` (sonnet), `aso-reviewer` (sonnet, independent review)

### nextc-ecc

| Skill | Command | Purpose |
|-------|---------|---------|
| strategic-compact | `/strategic-compact` | Keep a long session cheap and coherent: decide between continuing, `/compact` with focus text, a fresh session with a handoff, or a fork, and record what compaction would lose. Model-invocable. |
| session-handoff | `/session-handoff` | Write or load a per-project handoff file (`.claude/handoff.md`): goal, evidenced state, decisions, what failed, exact next step. Replaces save-session and resume-session. |
| learn-eval | `/learn-eval` | Record a lesson where it will load next time: auto memory, project CLAUDE.md, a proposed project skill, or a hook/permission rule. |
| search-first | `/search-first` | Look for an existing solution in the repo and the right registry (pub.dev, npm, Go, Unity/OpenUPM, GitHub) and judge candidates before writing custom code. Model-invocable. |
| verification-loop | `/verification-loop` | Static checks (and a build on request) for Flutter, Go, TypeScript and Unity, reporting each claim as verified with its command or unverified. |
| council | `/council` | Settle a real fork between stated options with evidence-citing voices; returns a decision table and a recommendation. Model-invocable. |
| adversarial-review | `/adversarial-review` | Two-independent-reviewer gate for high-stakes artifacts that are not a plain diff (specs, migrations, release checklists). Model-invocable. Adapted from affaan-m/ecc (santa-method). |
| team-builder | `/team-builder` | Compose a small ad-hoc group of subagents for non-feature work (competing hypotheses, review lenses, research), with lead synthesis. |
| codebase-onboarding | `/codebase-onboarding` | Verified orientation map of an unfamiliar Flutter, Unity, Go or TypeScript repo, with "where to change X". |
| code-tour | `/code-tour` | CodeTour `.tour` walkthrough with verified anchors. Adapted from affaan-m/ecc. |
| production-audit | `/production-audit` | Evidence-based release-readiness audit (mobile store readiness, backend, web): each item pass, gap or unknown, no numeric score. Adapted from affaan-m/ecc. |
| canary-watch | `/canary-watch` | Smoke-check a deployed URL or API against a stated baseline after a release. Adapted from affaan-m/ecc. |
| opensource-pipeline | `/opensource-pipeline` | Prepare a private repo for public release in a staging copy, with a leak audit beyond secrets and an evidence checklist. |
| accessibility | `/accessibility` | WCAG 2.2 AA design and audit for web and native UIs (screen readers, keyboard and switch access, target size, contrast), with findings and an ADR template. Adapted from affaan-m/ecc. |
| safety-guard | `/safety-guard` | Explain which guards exist in this setup and add a temporary project-scoped restriction for a risky session. |

Agents: `planner` (fable; designs the solution first, with a required Design section for targets and workload, access patterns and data model, indexes, critical-path cost on server and client, resources and limits, concurrency, failure and overload, migration and lifecycle, proof, and the alternative rejected, then writes the plan file itself; may read official docs with `WebSearch`/`WebFetch`), `architect` (fable, adversarial plan/design reviewer; judges the design before the steps, and a data-touching plan with no design is a HIGH finding), `code-reviewer` (sonnet; stack-aware, includes the silent-failure, performance and data-access, and design-longevity checklists), `critical-reviewer` (fable at high, opus at xhigh as fallback; always runs when a change touches auth, payments, user data, secrets, concurrency or schema; its verdict is appended to the project's `docs/qc/critical-reviews.md`), `security-reviewer` (sonnet, read-only), `opensource-forker` (sonnet), `opensource-sanitizer` (sonnet); the two opensource agents read one shared secret-pattern list

Hooks (details in `nextc-ecc/hooks/README.md`):
- PreToolUse gates that print nothing on pass: `block-no-verify`, `config-protection`, `pre-commit-quality`.
- `proof-gate`: notes code edits and the checks that ran after them (PostToolUse, PostToolUseFailure). When a turn ends with code changed and no check passed since, it sends Claude back once (Stop, as non-error feedback) to run the covering checks and report each command with its result; a task marked completed by an agent with unchecked edits of its own stays open once (TaskCompleted). It runs nothing itself and never blocks a tool. It skips prose, the session's scratchpad and files deleted since, and at Stop stands down while a background subagent or teammate runs (a background dev server or watcher does not count) and when the reply ends with a question; both events stand down inside `/autopilot` runs and with `PROOF_GATE=off`.

Five earlier hooks were removed after measurement showed they did nothing useful; destructive commands now go through `permissions.ask` rules instead. Thirteen rarely used skills are `disable-model-invocation` (user-invoked only).

### nextc-claude-toolbox

| Skill | Command | Purpose |
|-------|---------|---------|
| validate | `/validate` | Validate plugins against Claude Code specs and repo conventions |
| skill-audit | `/skill-audit` | Deep audit of skill quality against skill-creator best practices |
| writing-skills | `/writing-skills` | Author/revise a skill by pressure-testing it (TDD for skill docs). Adapted from obra/Superpowers. |
| rules-distill | `/rules-distill` | Promote principles repeated across skills into rule files, with per-candidate approval. Adapted from affaan-m/ecc. |

### The mods

Seven mods replace the old `nextc-hud` plugin. Each is TypeScript that runs inside Claude Code 2.1.323 or later, does one job, works alone (no dependency on another plugin), keeps its state in the session only (nothing is persisted), draws nothing where no surface exists (`claude -p`, the SDK) and raises no toast except where named. None denies, rewrites or approves a tool call. Helper files shared by several mods are copied into each mod's `hooks/kit/`; `tests/mod-kit.test.mjs` fails when the copies differ. Each mod's own README holds the detail. If the old `nextc-hud` is installed, uninstall it first with `claude plugin uninstall nextc-hud@nextc-claude`.

#### nextc-context

- **Job:** the context window at a glance, with prepared Compact and Fresh start actions and a handoff file.
- **Command:** `/nextc-ctx [on|off|compact|handoff [write]]`. The actions fill the prompt box (never over a draft, never sent).
- **Options:** `row` (true), `heavy_percent` (50), `act_percent` (80), `heavy_tokens` (200000), `auto_handoff` (true).
- **Row:** always, once the engine has reported tokens or cost: context used, compactions, cost estimate, last-turn change, rate limits, a chart of the last 12 turn-end readings, and the two buttons at heavy and act now. No threshold toast.
- **Reads and writes:** the engine's context, cost and rate-limit figures; writes `.claude/handoff.md` (previous kept as `.prev.md`) once at act now, with one toast saying so, from one model pass over the session transcript (not above 400,000 tokens). The weather-icon, chart and delta code in `hooks/lib/weather.ts` derives from Apache-2.0 upstream code (`LICENSE-APACHE-2.0.txt`, `NOTICE.md`).

#### nextc-agents

- **Job:** who is working on what.
- **Command:** `/nextc-crew [off]` opens or closes the agents pane (roster, per-agent activity, the shared task list, progress).
- **Options:** none.
- **Row:** one summary row only while a running, pending, waiting or idle agent exists and the pane is closed. Nothing opens by itself; no toast.
- **Reads and writes:** the engine's agent list, tool calls of agent loops (names only) and the task tools; writes nothing. A 5-second refresh runs only while the pane is open and an agent works.

#### nextc-runs

- **Job:** long-running work: an autopilot run, the project runs the build, explore, ASO and kickoff skills record, a build card, one done notice.
- **Commands:** `/nextc-autopilot-watch [run-id|list|off]` (pane with step progress, live worker, decider calls, cost against budget, ledger age, last error, and a Stop button behind a confirm step); `/nextc-runs [watch [build|explore|idea|aso|kickoff]|off]`.
- **Options:** `done_notice` (`toast+sound`; or `toast`, `sound`, `off`), `done_after_seconds` (60), `build_card` (true).
- **Row:** only while a project run is live or ended under 3 minutes ago, or an autopilot run is watched. Panes open only on a command. Toasts: the done notice, and `stale` once per watched run.
- **Reads and writes:** `~/.claude/autopilot/<run-id>/` files, `docs/buildlog.md`, build logs, `docs/explore/state.json`, `docs/idea-explorations/`, `aso/.pipeline-state.json`, `.kickoff/state.json`; its one write is an autopilot run's empty `STOP` file, only after a confirm and only into an existing run folder that holds a `lock`. Plays `sounds/done.wav` (macOS). Scans every 15 or 60 seconds only while a surface draws and a run is visible.

#### nextc-board

- **Job:** where the project stands, from the project's own files.
- **Command:** `/nextc-board [overview|tasks|quality|off]` opens the pane (header, idea-to-store path line, three tabs; `[next task]` fills the prompt box).
- **Option:** `task_typeahead` (true): `#` lists up to eight open tasks from `docs/tasks.md`.
- **Row:** none.
- **Reads and writes:** `docs/tasks.md`, `docs/buildlog.md`, `docs/qc/critical-reviews.md`, `CHANGELOG.md`, `.git/HEAD`, `pubspec.yaml`, `package.json`, `ProjectSettings/ProjectSettings.asset`; writes nothing. No session-live facts are shown.

#### nextc-critical

- **Job:** after a turn that changed code, find the files with critical logic and make sure a `critical-reviewer` has seen them.
- **Command:** `/nextc-critical` prints the state.
- **Options:** `check` (true), `followup` (`fill`; or `send`, `off`), `paths` (built-in list), `model` (haiku).
- **Row:** only while critical files wait for a review or a reviewer runs; the `[ Review ]` button fills the request. A path pattern is the floor a model reply cannot remove. `fill` puts one request into an empty prompt box per set of waiting files; `send` submits one message per prompt the person sent. No toast; never runs in `claude -p` or autopilot runs.
- **Reads and writes:** one small model call per turn that changed code, with at most 12 files and 12,000 characters of changed code; reads and writes no file.

#### nextc-turn

- **Job:** lines under each answer: the proof line (whether the code was checked after the last edit), the used line (skills and subagents), and a lesson offer.
- **Command:** `/nextc-lesson [off]` fills a `/learn-eval` request for a correction (for three turns).
- **Options:** `used_line` (true), `proof_line` (true; off also stops the tracking), `lesson_offer` (true), `verify_commands` (none).
- **Row:** none. The proof line is display only: `nextc-ecc`'s proof gate is what asks, and the two share their check and edit patterns by copy.
- **Reads and writes:** nothing on disk; no model call, no timer.

#### nextc-replay

- **Job:** step through the last turn's file edits one diff at a time.
- **Command:** `/nextc-replay` (pane; in the band where no pane fits).
- **Option:** `hint` (false): a one-line hint with a Replay button from the end of a turn with edits until the next turn starts.
- **Row:** the hint only, when `hint` is on.
- **Reads and writes:** reads a file once before `Write` replaces it; writes nothing. Licence Apache-2.0: based on `replay-theater` from anthropics/claude-code-playground (`LICENSE`, `NOTICE.md`).

### nextc-hud (retired)

A tombstone kept for one release: no features and no options. It raises one toast per session start where a screen draws, and `/hud` prints which mod replaced what.
Uninstall it with `claude plugin uninstall nextc-hud@nextc-claude`.

## Pipeline

```
/idea-explore ──(evidence imported)──→ /product-explore ──→ /flutter-kickoff ──→ /feature-dev ──→ /cleanup
 (evidence + lenses)                      (decision memo)       (project)          (features)

/product-explore ──→ /unity-kickoff ──→ /feature-dev ──→ /cleanup
     (decision memo)    (game project)     (features)

/flutter-kickoff and /unity-kickoff: --proposal <path> --docs-only | --stop-after <step> --ios-signing <team> (flutter) | --editor <version> (unity)

/clarify ──→ /feature-dev ──→ /cleanup
                  ↓
          /team-feature-dev (parallel variant)

/bug-fix ──→ /cleanup (if 3+ files changed)

/blueprint ──→ /autopilot plan ──→ (user runs autopilot-run.mjs, or asks Claude to) ──→ report.md

/product-explore (BUILD, name open) ──→ /aso-naming --from-proposal ──→ /aso-pipeline run | express

/product-explore (memo with criteria) ──→ build and ship ──→ /product-review ──→ /product-explore --update (when the numbers change the decision)
```

## Rules (16)

**All projects:** agents, safety, practices, git-workflow, agentic-awareness, project-docs, testing-policy, code-comments, verify-before-claim, stop-and-diagnose, tool-preferences, ui-ux-design, latest-spec-wins, skill-authoring, engineering-bar (design before code: target and workload, data model from access patterns, critical-path cost, limits with concurrency and failure, the alternative rejected and the proof; the sourced checklist is `rules-references/engineering-bar.md`), heavy-commands (titled "Approvals and Heavy Commands"; it holds the two asking levels that `nextc-core`'s `ask_level` option selects)

Fifteen rules load every session; `skill-authoring` is path-scoped (it loads only when files matching `**/SKILL.md`, `**/skills/**` or `**/agents/*.md` are involved). The always-loaded total is about 35.8 KB (`wc -c rules/nextc-claude/*.md` minus `skill-authoring.md`: 35,761 bytes on 2026-11-29). Incident stories, tier tables and long procedures live in `rules-references/` and are read on demand, so a rule edit that grows the loaded set should move detail there. There is no per-reply context block; do not add one.

## Design Principles

- **Project-agnostic** — no hardcoded project paths or domain terms
- **Composable** — skills chain into each other or run standalone
- **Modular** — install only the plugins you need
- **Idempotent** — `setup-rules.sh` and all skills are safe to re-run

See [README.md](../README.md) for full setup instructions and dependency install commands.
