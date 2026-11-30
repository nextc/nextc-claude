// nextc-hud is a tombstone: the plugin was split into seven mods. It has no features and no
// options; it only tells a person who still has it installed what replaced each part.
import type { Register } from 'claude-code'

const TOAST_TEXT =
  'nextc-hud was split into smaller mods and does nothing now. Run /hud to see which replaces what, then: claude plugin uninstall nextc-hud@nextc-claude'

// Old part -> the mod and command that took it over, or what became of it.
const REPLACEMENTS: readonly (readonly [string, string])[] = [
  ['Context row, Compact and Fresh start actions, handoff file (/hud, /hud compact, /hud handoff)', 'nextc-context: /nextc-ctx'],
  ['Agents pane (/hud agents)', 'nextc-agents: /nextc-crew'],
  ['Project run monitor (/hud watch, /hud runs)', 'nextc-runs: /nextc-runs'],
  ['Autopilot monitor (/autopilot-watch)', 'nextc-runs: /nextc-autopilot-watch'],
  ['Build card, done toast and chime', 'nextc-runs, option done_notice'],
  ['Project pane (/hud project), # task typeahead', 'nextc-board: /nextc-board'],
  ['Critical-review check and follow-up (/hud review)', 'nextc-critical: /nextc-critical'],
  ['Proof line, used line, lesson capture (/hud lesson)', 'nextc-turn: /nextc-lesson'],
  ['Replay of the last turn\'s edits', 'nextc-replay: /nextc-replay (new)'],
  ['/hud usage, advise, costs, proof, status, coach; session history; build warning toast', 'removed, no replacement'],
]

function oldToNew(): string {
  const lines = REPLACEMENTS.map(([from, to]) => `- ${from}: ${to}`)
  return [
    'nextc-hud was split into seven mods. Install the ones you want, then remove this plugin.',
    '',
    ...lines,
    '',
    'Install a mod: claude plugin install <mod>@nextc-claude',
    'Remove this plugin: claude plugin uninstall nextc-hud@nextc-claude',
    'Option values are not carried over; each mod starts from its own defaults.',
  ].join('\n')
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    try {
      await $.command.register({
        name: 'hud',
        description: 'nextc-hud was split into seven mods: shows which mod replaces what',
        immediate: true,
      })
    } catch (err) {
      // A name another plugin already holds: the toast still says what to do.
      $.ui.log(`[nextc-hud command.register] ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
    }
    try {
      if ((await $.session.surfaces()).length > 0) $.ui.toast(TOAST_TEXT)
    } catch (err) {
      $.ui.log(`[nextc-hud session.start] ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
    }
    return next(e)
  })

  on('command.run', { command: 'hud' }, async () => ({ text: oldToNew() }))
}
