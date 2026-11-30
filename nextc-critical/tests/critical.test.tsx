import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

const CWD = '/work/app'
const NOW = Date.parse('2026-11-30T10:00:00Z')

type World = {
  toasts: string[]
  fills: string[]
  submits: string[]
  logs: string[]
  asked: { model: string; prompt: string }[]
  draft: string
  /** What the check's model answers: text, or an Error for a call that got no answer. */
  reply: string | Error
  /** What the engine answers a prompt fill with. */
  isFillRefused: boolean
  /** What the tool.call below the mod answers. */
  toolResult: Record<string, unknown>
  /** True when the engine drops a submitted prompt. */
  isSubmitDropped: boolean
}

// The engine beneath the mod: a terminal that draws, a prompt box that records what is put in it
// and what is submitted, a small model that answers what the test says, and a clock that stands still.
function world(on: On, opts: { surfaces?: string[] } = {}): World {
  const w: World = { toasts: [], fills: [], submits: [], logs: [], asked: [], draft: '', reply: '{"critical": [], "why": ""}', isFillRefused: false, toolResult: { result: {} }, isSubmitDropped: false }
  mock.clock(on, { now: NOW })
  on('session.surfaces', () => ({ value: (opts.surfaces ?? ['terminal']) as never }))
  on('session.cwd', () => ({ value: CWD }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('prompt.read', () => ({ value: { text: w.draft, cursor: w.draft.length } }))
  on('prompt.fill', (_, e) => {
    if (w.isFillRefused) return { isFilled: false }
    w.fills.push(e.text)
    return { isFilled: true }
  })
  on('prompt.submit', (_, e) => {
    w.submits.push(e.text)
    return w.isSubmitDropped && !e.text.startsWith('do the work') ? { drop: 'refused' } : { text: e.text }
  })
  on('ui.toast', (_, e) => {
    w.toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.log', (_, e) => {
    w.logs.push(e.text)
    return { value: undefined }
  })
  on('model.complete', (_, e) => {
    w.asked.push({ model: e.model, prompt: String(e.prompt) })
    if (w.reply instanceof Error) return { value: { isAnswered: false, reason: w.reply.message } } as never
    return { value: { isAnswered: true, text: w.reply, usage: { input_tokens: 1, output_tokens: 1 } } } as never
  })
  on('tool.call', () => w.toolResult as never)
  on('agent.spawn', () => ({ model: 'resolved-model', agentId: 'a0' }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  return w
}

const start = ($: Engine) => $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })

// The person sends a prompt: this is what allows the mod one follow-up message.
const typed = ($: Engine, text = 'do the work') => $.prompt.submit({ text, origin: { kind: 'composer' } } as never)

// The check after a turn runs detached; this lets its chain of awaits finish.
const settle = async () => {
  for (let i = 0; i < 2000; i++) await Promise.resolve()
}

const edit = ($: Engine, file: string, text = 'b') => $.tool.call({ tool: 'Edit', file_path: `${CWD}/${file}`, old_string: 'a', new_string: text } as never)
const endTurn = async ($: Engine, turnId: string) => {
  await $.turn.complete({ answer: 'x', durationMs: 1, isAborted: false, turnId, reason: 'answer' })
  await settle()
}

const spawnArgs = (subagentType: string) => ({
  tool_use_id: 't', prompt: 'p', description: 'd', subagentType,
  provider: { plugin: 'engine', tier: 'core' as const }, model: 'sonnet', parentModel: 'opus', background: true, fork: false,
})

const band = (columns: number, props: Record<string, unknown> = {}) => ({
  plugin: 'nextc-critical',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: columns - 5, scroll: { offset: 0, bodyRows: 10 }, view: {}, ...props },
} as const)

async function bandText($: Engine, columns: number, surface: 'terminal' | 'desktop' = 'terminal', props: Record<string, unknown> = {}): Promise<string> {
  const ui = await $.ui.mount({ ...band(columns, props), surface })
  const text = (await ui.findAll({ type: 'Text' })).map((t) => t.text).join('')
  await ui.unmount()
  return text.trimEnd()
}

const cmd = (args = '') => ({ command: 'nextc-critical', args, origin: { kind: 'composer' as const }, presentation: { isFullscreen: true, columns: 80 } })
const asksForReview = (texts: string[]) => texts.filter((t) => t.includes('critical-reviewer'))

test('a critical edit shows in the row on every surface, a turn end fills the request once, and a critical-reviewer pass clears it', async ($, on) => {
  const w = world(on)
  await start($)
  await typed($)
  await edit($, 'lib/widgets/card.dart')
  expect(await bandText($, 160)).toBe('')
  await edit($, 'lib/auth/login.dart')
  for (const surface of ['terminal', 'desktop'] as const) expect(await bandText($, 160, surface)).toBe('1 critical file not reviewed')
  await endTurn($, 't1')
  await endTurn($, 't2')
  // The path alone marks it (the model finds nothing); the default asks by filling the box, once.
  expect(w.fills.length).toBe(1)
  expect(w.fills[0]).toContain('Critical logic changed with no critical-reviewer pass yet: `lib/auth/login.dart`.')
  expect(asksForReview(w.submits)).toEqual([])
  expect(w.toasts).toEqual([])
  await $.agent.spawn(spawnArgs('nextc-ecc:critical-reviewer'))
  expect(await bandText($, 160)).toBe('critical review running (resolved-model) · 2 files')
  await $.turn.complete({ answer: 'verdict', durationMs: 1, isAborted: false, turnId: 's', agentId: 'a0', reason: 'answer' })
  expect(await bandText($, 160)).toBe('')
  expect((await $.command.run(cmd())).text).toContain('Nothing is waiting for one.')
})

test('a code-reviewer pass does not count as the critical review', { options: { followup: 'off' } }, async ($, on) => {
  const w = world(on)
  await start($)
  await $.tool.call({ tool: 'Write', file_path: `${CWD}/supabase/migrations/0001.sql`, content: 'x' } as never)
  await $.agent.spawn(spawnArgs('nextc-ecc:code-reviewer'))
  await $.turn.complete({ answer: 'ok', durationMs: 1, isAborted: false, turnId: 's', agentId: 'a0', reason: 'answer' })
  await endTurn($, 't1')
  expect(await bandText($, 160)).toBe('1 critical file not reviewed')
  expect(w.toasts).toEqual([])
  expect(w.fills).toEqual([])
  expect(w.submits).toEqual([])
})

test('an interrupted critical-reviewer leaves its files waiting', async ($, on) => {
  world(on)
  await start($)
  await edit($, 'lib/auth/login.dart')
  await $.agent.spawn(spawnArgs('nextc-ecc:critical-reviewer'))
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: true, turnId: 's', agentId: 'a0', reason: 'aborted' } as never)
  expect(await bandText($, 160)).toBe('1 critical file not reviewed')
})

test('the check marks critical logic in a file with an ordinary name; the row never shows the check in flight or a finished review', async ($, on) => {
  const w = world(on)
  w.reply = '{"critical": ["lib/services/order_service.dart"], "why": "It grants a purchase after payment."}'
  await start($)
  await typed($)
  await edit($, 'lib/services/order_service.dart', 'grantPurchase(user)')
  await $.tool.call({ tool: 'Edit', file_path: `${CWD}/README.md`, old_string: 'a', new_string: 'docs' } as never)
  expect(await bandText($, 160)).toBe('')
  await $.turn.complete({ answer: 'x', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
  // The check is in flight here: nothing is drawn for it.
  expect(await bandText($, 160)).not.toContain('checking')
  await settle()
  expect(w.asked.length).toBe(1)
  expect(w.asked[0]!.model).toBe('haiku')
  expect(w.asked[0]!.prompt).toContain('grantPurchase(user)')
  expect(w.asked[0]!.prompt).not.toContain('README.md')
  expect(await bandText($, 160)).toBe('1 critical file not reviewed')
  expect(w.fills.length).toBe(1)
  expect(w.fills[0]).toContain('order_service.dart`. Per the practices rule')
  // SECURITY: the model's own words never reach the message Claude acts on or the command text the model reads; the person gets them as a toast.
  expect(w.fills[0]).not.toContain('grants a purchase')
  const toastsBefore = w.toasts.length
  expect((await $.command.run(cmd())).text).not.toContain('grants a purchase')
  expect(w.toasts.slice(toastsBefore)).toEqual(["The check's reason: It grants a purchase after payment."])
  // The same set of waiting files is not asked for again, whatever the next turns do.
  for (const turnId of ['t2', 't3']) {
    await edit($, 'lib/services/order_service.dart', `fix ${turnId}`)
    await endTurn($, turnId)
  }
  expect(w.asked.length).toBe(3)
  expect(w.fills.length).toBe(1)
  // A turn that changed no code asks no model.
  await endTurn($, 't4')
  expect(w.asked.length).toBe(3)
})

test('a clean verdict asks for nothing; a review that already ran in the turn is not asked for again', async ($, on) => {
  const w = world(on)
  w.reply = '{"critical": ["lib/services/order_service.dart"], "why": "x"}'
  await start($)
  await edit($, 'lib/services/order_service.dart')
  await $.agent.spawn(spawnArgs('nextc-ecc:critical-reviewer'))
  await $.turn.complete({ answer: 'verdict', durationMs: 1, isAborted: false, turnId: 's', agentId: 'a0', reason: 'answer' })
  await endTurn($, 't1')
  expect(w.fills).toEqual([])
  expect(w.submits).toEqual([])
  expect(await bandText($, 160)).toBe('')
})

test('fill leaves a draft alone and tries again at a later turn; a refused box asks nothing and raises no toast', async ($, on) => {
  const w = world(on)
  await start($)
  await edit($, 'lib/auth/a.dart')
  w.draft = 'my own words'
  await endTurn($, 't1')
  expect(w.fills).toEqual([])
  w.draft = ''
  w.isFillRefused = true
  await endTurn($, 't2')
  expect(w.fills).toEqual([])
  w.isFillRefused = false
  await endTurn($, 't3')
  expect(w.fills.length).toBe(1)
  expect(w.toasts).toEqual([])
})

test('send submits one message per prompt of the person and uses the grant up first; with no grant it fills the box', { options: { followup: 'send' } }, async ($, on) => {
  const w = world(on)
  await start($)
  await edit($, 'lib/auth/a.dart')
  await endTurn($, 't0')
  expect(asksForReview(w.submits)).toEqual([])
  expect(w.fills.length).toBe(1)
  await typed($)
  await edit($, 'lib/auth/b.dart')
  await endTurn($, 't1')
  expect(asksForReview(w.submits).length).toBe(1)
  expect(w.submits.at(-1)).toContain('`lib/auth/a.dart`, `lib/auth/b.dart`')
  // The turns the message starts (nobody typed) edit fixes: checked, but no second message goes out.
  await edit($, 'lib/auth/c.dart')
  await endTurn($, 't2')
  expect(asksForReview(w.submits).length).toBe(1)
  expect(w.fills.length).toBe(2)
  expect(w.toasts).toEqual([])
})

test('a prompt that is not the person\'s (plugin, task notification, peer) grants no follow-up', { options: { followup: 'send' } }, async ($, on) => {
  const w = world(on)
  await start($)
  for (const kind of ['plugin', 'task-notification', 'peer']) await $.prompt.submit({ text: 'x', origin: kind === 'plugin' ? { kind, name: 'other' } : { kind } } as never)
  await edit($, 'lib/auth/a.dart')
  await endTurn($, 't1')
  expect(asksForReview(w.submits)).toEqual([])
  expect(w.fills.length).toBe(1)
})

test('a message the engine drops falls back to the prompt box', { options: { followup: 'send' } }, async ($, on) => {
  const w = world(on)
  w.isSubmitDropped = true
  await start($)
  await typed($)
  await edit($, 'lib/auth/a.dart')
  await endTurn($, 't1')
  expect(w.fills.length).toBe(1)
})

test('followup off sends and fills nothing; the row still shows the count', { options: { followup: 'off' } }, async ($, on) => {
  const w = world(on)
  await start($)
  await typed($)
  await edit($, 'lib/auth/a.dart')
  await endTurn($, 't1')
  expect(w.fills).toEqual([])
  expect(asksForReview(w.submits)).toEqual([])
  expect(w.toasts).toEqual([])
  expect(await bandText($, 160)).toBe('1 critical file not reviewed')
})

test('with the check off no model is asked and the path floor still marks the file', { options: { check: false } }, async ($, on) => {
  const w = world(on)
  await start($)
  await edit($, 'lib/auth/a.dart')
  await edit($, 'lib/services/order_service.dart')
  await endTurn($, 't1')
  expect(w.asked).toEqual([])
  expect(await bandText($, 160)).toBe('1 critical file not reviewed')
})

test('where nothing can draw nothing is checked or sent', async ($, on) => {
  const w = world(on, { surfaces: [] })
  await start($)
  await typed($)
  await edit($, 'lib/auth/a.dart')
  await endTurn($, 't1')
  expect(w.asked).toEqual([])
  expect(w.fills).toEqual([])
  expect(asksForReview(w.submits)).toEqual([])
})

test('a model call with no answer leaves the path floor result, with no toast; an interrupted turn keeps its changes', async ($, on) => {
  const w = world(on)
  w.reply = new Error('boom')
  await start($)
  await edit($, 'lib/auth/a.dart')
  await edit($, 'lib/services/order_service.dart', 'grantPurchase(user)')
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: true, turnId: 't0', reason: 'aborted' } as never)
  await settle()
  expect(w.asked).toEqual([])
  await endTurn($, 't1')
  expect(w.asked.length).toBe(1)
  expect(await bandText($, 160)).toBe('1 critical file not reviewed')
  expect(w.fills[0]).toContain('`lib/auth/a.dart`')
  expect(w.toasts).toEqual([])
  expect(w.logs.some((l) => l.includes('[nextc-critical critical check] boom'))).toBe(true)
})

test('a tool call passes through unchanged; a denied or failed edit is not noted', async ($, on) => {
  const w = world(on)
  await start($)
  w.toolResult = { result: { ok: 1 } }
  const ran = await $.tool.call({ tool: 'Read', file_path: `${CWD}/lib/auth/a.dart` } as never)
  expect((ran as { result: unknown }).result).toEqual({ ok: 1 })
  const edited = await $.tool.call({ tool: 'Edit', file_path: `${CWD}/lib/auth/a.dart`, old_string: 'a', new_string: 'b' } as never)
  expect((edited as { result: unknown }).result).toEqual({ ok: 1 })
  expect(await bandText($, 160)).toBe('1 critical file not reviewed')
  w.toolResult = { deny: 'no' }
  expect(((await $.tool.call({ tool: 'Edit', file_path: `${CWD}/lib/auth/b.dart`, old_string: 'a', new_string: 'b' } as never)) as { deny?: string }).deny).toBe('no')
  w.toolResult = { isError: true, result: {} }
  await edit($, 'lib/auth/c.dart')
  expect(await bandText($, 160)).toBe('1 critical file not reviewed')
})

test('/clear resets the files, the work and the grant', { options: { followup: 'send' } }, async ($, on) => {
  const w = world(on)
  await start($)
  await typed($)
  await edit($, 'lib/auth/a.dart')
  expect(await bandText($, 160)).toBe('1 critical file not reviewed')
  await $.session.end({ reason: 'clear', sessionId: 'sess-1' } as never)
  expect(await bandText($, 160)).toBe('')
  await edit($, 'lib/auth/b.dart')
  await endTurn($, 't1')
  expect(asksForReview(w.submits)).toEqual([])
  expect(w.fills.length).toBe(1)
  expect(w.fills[0]).not.toContain('a.dart')
})

test('the row yields to a survey and fits a narrow band', async ($, on) => {
  world(on)
  await start($)
  await edit($, 'lib/auth/a.dart')
  expect(await bandText($, 160, 'terminal', { hasSurvey: true })).toBe('')
  expect((await bandText($, 40)).length).toBeLessThanOrEqual(40)
})

test('the Review button fills the request even with followup off; a draft is kept and the press says so', { options: { followup: 'off' } }, async ($, on) => {
  const w = world(on)
  await start($)
  await edit($, 'lib/auth/a.dart')
  const ui = await $.ui.mount({ ...band(160), surface: 'terminal' })
  await ui.press({ key: 'review' })
  expect(w.fills.length).toBe(1)
  expect(w.fills[0]).toContain('`lib/auth/a.dart`')
  expect(w.toasts).toEqual([])
  w.draft = 'my own words'
  await ui.press({ key: 'review' })
  expect(w.fills.length).toBe(1)
  expect(w.toasts.length).toBe(1)
  expect(w.toasts[0]).toContain('has a draft')
  await ui.unmount()
})

test('the path option replaces the built-in list', { options: { paths: '^lib/pay' } }, async ($, on) => {
  world(on)
  await start($)
  await edit($, 'lib/auth/a.dart')
  expect(await bandText($, 160)).toBe('')
  await edit($, 'lib/pay/a.dart')
  expect(await bandText($, 160)).toBe('1 critical file not reviewed')
})
