import type { On } from 'claude-code'
import type { Engine } from 'claude-code/testing'
import { expect, test } from 'claude-code/testing'

import { clean, truncate } from '../hooks/kit/base'
import { findCommand } from '../hooks/kit/prompt'
import { fitRow, rowText, type Item } from '../hooks/kit/row'
import { NOT_CODE, TEST_PATH, isEditTool, isProse, projectPath } from '../hooks/kit/edits'

// The kit's `$` calls (canDraw, logDebug, fillPrompt, pressAction) are reached through this mod's own
// hooks: the check after a turn and the row's Review button. The test mocks the services beneath
// them and reads what the engine was asked.
const CWD = '/work/app'

type Rig = { fills: string[]; toasts: string[]; logs: { text: string; to: string }[]; asked: number; draft: string; isRefused: boolean; surfaces: ('terminal' | 'desktop')[]; isBoxBroken: boolean }

function rig(on: On): Rig {
  const r: Rig = { fills: [], toasts: [], logs: [], asked: 0, draft: '', isRefused: false, surfaces: ['terminal'], isBoxBroken: false }
  on('session.surfaces', () => ({ value: r.surfaces as never }))
  on('session.cwd', () => ({ value: CWD }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('prompt.read', () => {
    if (r.isBoxBroken) return { value: undefined } as never
    return { value: { text: r.draft, cursor: r.draft.length } }
  })
  on('prompt.fill', (_, e) => {
    // The engine strips a refusal cause a hook writes, so the 'no_composer' branch cannot be reached here.
    if (r.isRefused) return { isFilled: false }
    r.fills.push(e.text)
    return { isFilled: true }
  })
  on('model.complete', () => {
    r.asked += 1
    return { value: { isAnswered: true, text: '{"critical": [], "why": ""}', usage: { input_tokens: 1, output_tokens: 1 } } } as never
  })
  on('ui.toast', (_, e) => {
    r.toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.log', (_, e) => {
    r.logs.push({ text: e.text, to: e.to })
    return { value: undefined }
  })
  on('tool.call', () => ({ result: {} }) as never)
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  return r
}

const settle = async () => {
  for (let i = 0; i < 2000; i++) await Promise.resolve()
}

// A turn that edited one file of the project and ended.
async function editAndEnd($: Engine, file: string): Promise<void> {
  await $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', file_path: `${CWD}/${file}`, old_string: 'a', new_string: 'b' } as never)
  await $.turn.complete({ answer: 'x', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
  await settle()
}

async function pressReview($: Engine): Promise<void> {
  const ui = await $.ui.mount({
    plugin: 'nextc-critical', component: 'AbovePrompt', surface: 'terminal',
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 10 }, view: {} },
  } as never)
  await ui.press({ key: 'review' })
  await ui.unmount()
}

const ITEMS: Item[] = [
  { id: 'ctx', long: 'ctx 23% (46k of 200k)', short: 'ctx 23%', isWarning: false, isRequired: true, isLongEssential: true },
  { id: 'cost', long: '~$3.10 est', short: '~$3.10', isWarning: false, isRequired: false },
  { id: 'limit', long: '5h 23%', short: null, isWarning: true, isRequired: false },
  { id: 'act', long: 'Compact', short: 'Compact', isWarning: false, isRequired: false, button: 'compact' },
]

test('fitRow keeps required text and never exceeds the width, at three widths', () => {
  for (const width of [20, 50, 120]) {
    const row = fitRow(ITEMS, width)
    expect(row.ids).toContain('ctx')
    const drawn = rowText(row)
    expect(drawn.length).toBeLessThanOrEqual(width)
  }
  const wide = fitRow(ITEMS, 120)
  expect(wide.ids).toEqual(['ctx', 'cost', 'limit', 'act'])
  expect(rowText(wide)).toBe('ctx 23% (46k of 200k) · ~$3.10 est · 5h 23% [ Compact ]')
  expect(wide.buttons).toEqual([{ key: 'compact', label: 'Compact' }])
  expect(wide.parts[2]?.isWarning).toBe(true)
})

test('fitRow uses short forms and drops optional items when the width is small', () => {
  const mid = fitRow(ITEMS, 30)
  expect(rowText(mid)).toContain('ctx 23%')
  expect(mid.ids).not.toContain('limit')
  expect(rowText(fitRow(ITEMS, 20)).length).toBeLessThanOrEqual(20)
})

test('truncate cuts with an ellipsis and handles tiny widths', () => {
  expect(truncate('abcdef', 4)).toBe('abc…')
  expect(truncate('abc', 4)).toBe('abc')
  expect(truncate('abc', 1)).toBe('a')
  expect(truncate('abc', 0)).toBe('')
})

test('clean drops control characters and rejects empty or non-string input', () => {
  expect(clean('a\u001b[31mb\nc\u0007  d')).toBe('a [31mb c d')
  expect(clean('x‮y')).toBe('x y')
  expect(clean('   ')).toBeNull()
  expect(clean(42)).toBeNull()
  expect(clean('a'.repeat(100), 10)).toBe(`${'a'.repeat(9)}…`)
})

test('canDraw is true only where a surface exists', async ($, on) => {
  const r = rig(on)
  r.surfaces = []
  await editAndEnd($, 'src/app.ts')
  expect(r.asked).toBe(0)
  r.surfaces = ['terminal']
  await $.turn.complete({ answer: 'x', durationMs: 1, isAborted: false, turnId: 't2', reason: 'answer' })
  await $.tool.call({ tool: 'Edit', file_path: `${CWD}/src/app.ts`, old_string: 'a', new_string: 'c' } as never)
  await $.turn.complete({ answer: 'x', durationMs: 1, isAborted: false, turnId: 't3', reason: 'answer' })
  await settle()
  expect(r.asked).toBe(1)
})

test('logDebug writes one line to the debug log with the plugin name', async ($, on) => {
  const r = rig(on)
  await editAndEnd($, 'lib/auth/a.dart')
  r.isBoxBroken = true
  await pressReview($)
  const lines = r.logs.filter((l) => l.text.startsWith('[nextc-critical pressAction] '))
  expect(lines).toHaveLength(1)
  expect(lines[0]!.to).toBe('debug')
})

test('fillPrompt fills an empty box, leaves a draft alone and explains a refusal', async ($, on) => {
  const r = rig(on)
  await editAndEnd($, 'lib/auth/a.dart')
  expect(r.fills).toHaveLength(1)
  expect(r.fills[0]).toContain('critical-reviewer')
  r.draft = 'my own words'
  await pressReview($)
  expect(r.fills).toHaveLength(1)
  expect(r.toasts).toHaveLength(1)
  expect(r.toasts[0]).toContain('has a draft')
  r.draft = ''
  r.isRefused = true
  await pressReview($)
  expect(r.toasts[1]).toContain('not taking text')
})

test('a press action stays quiet when the box was filled, speaks on a refusal and on a failure', async ($, on) => {
  const r = rig(on)
  await editAndEnd($, 'lib/auth/a.dart')
  r.fills.length = 0
  await pressReview($)
  expect(r.fills).toHaveLength(1)
  expect(r.toasts).toEqual([])
  r.isRefused = true
  await pressReview($)
  expect(r.toasts).toHaveLength(1)
  r.isRefused = false
  r.isBoxBroken = true
  await pressReview($)
  expect(r.toasts[1]).toBe('Could not prepare the review request. Try again.')
  expect(r.logs.filter((l) => l.text.startsWith('[nextc-critical pressAction] '))).toHaveLength(1)
})

test('findCommand matches a bare or plugin-qualified name', () => {
  expect(findCommand(['a', 'x:strategic-compact'], 'strategic-compact')).toBe('x:strategic-compact')
  expect(findCommand(['strategic-compact', 'x:strategic-compact'], 'strategic-compact')).toBe('strategic-compact')
  expect(findCommand(['a'], 'b')).toBeNull()
})

test('edit helpers tell code from prose and tests, and give project-relative paths', () => {
  expect(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].every(isEditTool)).toBe(true)
  expect(isEditTool('Read')).toBe(false)
  expect(projectPath('/work/app/src/a.ts', '/work/app')).toBe('src/a.ts')
  expect(projectPath('/elsewhere/a.ts', '/work/app')).toBe('/elsewhere/a.ts')
  expect(projectPath('/work/app/a.ts', null)).toBe('/work/app/a.ts')
  expect(isProse('docs/README.md')).toBe(true)
  expect(isProse('CHANGELOG')).toBe(true)
  expect(isProse('src/auth.ts')).toBe(false)
  expect(NOT_CODE.test('x.lock')).toBe(true)
  expect(TEST_PATH.test('tests/a.ts')).toBe(true)
  expect(TEST_PATH.test('src/a.test.ts')).toBe(true)
  expect(TEST_PATH.test('src/a.ts')).toBe(false)
})
