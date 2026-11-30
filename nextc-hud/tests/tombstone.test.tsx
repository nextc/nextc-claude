import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const CWD = '/work/app'

function world(on: On, surfaces: string[]) {
  const toasts: string[] = []
  on('session.surfaces', () => ({ value: surfaces as never }))
  on('session.cwd', () => ({ value: CWD }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.log', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  return toasts
}

test('a session start where a surface draws raises one toast naming the uninstall command', async ($, on) => {
  const toasts = world(on, ['terminal'])
  await $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })
  expect(toasts).toHaveLength(1)
  expect(toasts[0]).toContain('claude plugin uninstall nextc-hud@nextc-claude')
})

test('a session start with no surface raises no toast', async ($, on) => {
  const toasts = world(on, [])
  await $.session.start({ cwd: CWD, surface: null, isInteractive: false })
  expect(toasts).toEqual([])
})

test('/hud answers with the old-to-new table and the uninstall command', async ($, on) => {
  world(on, ['terminal'])
  await $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })
  const ran = await $.command.run({
    command: 'hud', args: '', origin: { kind: 'composer' as const }, presentation: { isFullscreen: true, columns: 80 },
  })
  for (const line of ['nextc-context: /nextc-ctx', 'nextc-agents: /nextc-crew', 'nextc-runs: /nextc-runs', 'nextc-runs: /nextc-autopilot-watch', 'nextc-board: /nextc-board', 'nextc-critical: /nextc-critical', 'nextc-turn: /nextc-lesson', 'nextc-replay: /nextc-replay', 'claude plugin uninstall nextc-hud@nextc-claude']) {
    expect(ran.text).toContain(line)
  }
})
