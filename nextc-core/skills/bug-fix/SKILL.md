---
name: bug-fix
description: Evidence-driven bug investigation and minimal fix. Use when something is broken or not working and the root cause is unclear.
when_to_use: |
  Triggers: "debug", "investigate", "figure out why", "not working", "broken", a regression, flaky behavior, or a failed earlier fix. Skip when the error message names the cause (typo, missing import), when the user already knows the root cause (just implement it), for build/compile errors with a clear message (fix them directly: minimal diff, re-run the failed check), and for "how do I do X" questions.
argument-hint: "[bug description]"
user-invocable: true
allowed-tools: Agent AskUserQuestion Read Glob Grep Bash Edit Write Skill TaskCreate TaskUpdate
---

# /bug-fix

Diagnosis first: observe, hypothesize, test, then the smallest fix.

Bug: $ARGUMENTS

## 0. Enough to investigate?

Concrete signals: an error message or log, reproduction steps, a named screen or feature, a screenshot. If there are none, ask 1-3 targeted questions in ONE `AskUserQuestion` (symptom, expectation, what changed recently), then continue. Do not run `/clarify` for bugs.

## 1. Observe

Restate the facts: the symptom, the expectation, where and when it happens, what changed recently. Gather context yourself (`git log --oneline -20` on the affected paths, the relevant code, `docs/tasks.md` known bugs, `docs/spec/` expected behavior). Use an Explore agent (model haiku) only if the area is large.

## 2. Hypothesize

Before changing code, name the root cause you suspect and the observation that separates it from the nearest alternative. When the evidence does not point to one cause, or the first hypothesis dies, widen to independent hypotheses, not variations of one idea. These lanes are prompts for that, not a quota:

| Lane | Focus |
|------|-------|
| H1 code path | Wrong condition, missing case, state not reset, race |
| H2 data / config / environment | Data shape, missing field, config or permission mismatch |
| H3 assumption / integration | Contract change, version mismatch, async or lifecycle ordering |

For each hypothesis: the one-sentence claim, the distinctive prediction it makes, and the observation that would kill it.

## 3. Investigate

For a small bug, test each hypothesis yourself, cheapest discriminating probe first. When the code area is large and there are several independent hypotheses, spawn one Explore agent per hypothesis in parallel (model haiku), each told to gather evidence FOR and AGAINST its hypothesis and return the strongest evidence, the critical unknown, and the cheapest discriminating probe, with `path:line` sources.

Rank evidence: direct reproduction, then primary source (code at path:line, config, log), then multiple sources converging, then single-source inference; down-rank circumstantial resemblance and speculation.

## 4. Synthesize

With one hypothesis, state the evidence that rules out its nearest alternative. With several, rank them by evidence, not intuition; merge two only when they share the same causal mechanism, and let the strongest non-leading one argue against the leader, which must answer with evidence.

Present: the observation, each hypothesis with its confidence and key evidence (path:line), the root cause, and the critical unknown if any. If confidence is high and the fix is low-risk, proceed. Otherwise ask once: fix it / run the probe first / investigate further. With low confidence, recommend the probe over guessing.

## 5. Fix

1. State what changes and where. Make the minimal change for the root cause: no refactoring, no speculative defenses.
2. Verify with the analyzer/typecheck and, if there is a reproduction path, confirm the symptom is gone. Builds, simulator/device runs, and test suites run only if the user asked; otherwise tag them unverified in the report. If the project has existing tests that cover the changed code, update and run only those.
3. **Retry rule** (`stop-and-diagnose.md`): a failed verification gets a written diagnosis (what failed, why, what you change) before the next attempt. Stop and report to the user with the evidence when you have no new diagnosis, and after two diagnosed attempts when the verification is a build or a device run. If each fix surfaces a new problem elsewhere, that signals the wrong architecture, not a bad hypothesis; raise it as a separate decision.

## 6. Review

A fix in one file outside critical logic: re-read the diff yourself. A larger fix: spawn `nextc-ecc:code-reviewer` (model sonnet) on the changed files, with the root cause and the symptom the fix must remove. Add `nextc-ecc:security-reviewer` (sonnet) for auth, payments, or user data, and always `nextc-ecc:critical-reviewer` (fable at high; opus at xhigh when Fable is unavailable) when the fix touches critical logic (auth, authorization, payments, user data, secrets, concurrency, schema). Fix CRITICAL and HIGH.

## 7. Cleanup

Only when the fix touched 3+ files or added helpers: `/cleanup <files>` (pipeline call, no prompt), then re-run the analyzer; revert a cleanup change that breaks it.

## 8. Docs and report

The fix is confirmed: suggest `doc-keeper` (or `/update-docs`) and spawn only on approval. Finish with a short report:

```
Root cause: <one sentence, path:line>
Fix: <file: change>
Verification: <what ran and passed / what is unverified>
Review: <result>
Eliminated: <alternative: what ruled it out>
Remaining risk: <or none>
```

## Gotchas

- A fix needs a root cause backed by evidence, not the first plausible one.
- Look for contradicting evidence, not only confirming evidence.
- If every hypothesis dies, generate new ones from a different angle; if the bug is environment-specific and unreproducible, ask the user for logs or device info; for external-service behavior, check its docs before asking.
- Regression cases belong in `docs/qc/` (via doc-keeper) so the bug cannot re-enter unnoticed.
