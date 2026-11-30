# nextc-hud (retired)

This plugin was split into seven small mods that each do one job. What is left here is a tombstone: it has no features and no options. On each session start where a screen draws, it raises one toast saying so, and `/hud` prints which mod replaced what. It is kept for one release and then removed.

## What to do

1. Install the mods you want:

   ```
   claude plugin install nextc-context@nextc-claude
   claude plugin install nextc-agents@nextc-claude
   claude plugin install nextc-runs@nextc-claude
   claude plugin install nextc-board@nextc-claude
   claude plugin install nextc-critical@nextc-claude
   claude plugin install nextc-turn@nextc-claude
   claude plugin install nextc-replay@nextc-claude
   ```

2. Remove this plugin, so the old row does not draw twice beside the new ones and the toast stops:

   ```
   claude plugin uninstall nextc-hud@nextc-claude
   ```

## Old to new

| Old | Now |
|---|---|
| Context row, `/hud compact`, `/hud handoff`, handoff file at act now | `nextc-context`, `/nextc-ctx` |
| Agents pane, `/hud agents` | `nextc-agents`, `/nextc-crew` |
| Project run monitor, `/hud watch`, `/hud runs` | `nextc-runs`, `/nextc-runs` |
| `/autopilot-watch` | `nextc-runs`, `/nextc-autopilot-watch` |
| Build card, done toast and chime | `nextc-runs`, option `done_notice` |
| Project pane, `/hud project`, `#` task typeahead | `nextc-board`, `/nextc-board` |
| Critical-review check, `/hud review` | `nextc-critical`, `/nextc-critical` |
| Proof line, used line, lesson capture | `nextc-turn`, `/nextc-lesson` |
| Replay of the last turn's edits | `nextc-replay`, `/nextc-replay` (new) |
| `/hud usage`, `advise`, `costs`, `proof`, `status`, `coach`; session history; build warning toast | Removed, no replacement |

## What does not carry over

- The 30 options under this plugin's settings are not migrated; each mod starts from its own defaults. Two defaults differ on purpose: the critical follow-up fills the prompt box instead of following `ask_level`, and no pane opens by itself.
- The session history this plugin kept in its own store is not read by any mod; it goes with the uninstall.
