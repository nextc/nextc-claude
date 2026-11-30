import { expect, mock, test } from 'claude-code/testing'
import type { Engine, MockClock } from 'claude-code/testing'
import type { On } from 'claude-code'

const CWD = '/work/app'
const NOW = Date.parse('2026-11-30T10:00:00Z')

type World = {
  files: Map<string, string>
  opens: string[]
  closes: string[]
  result: Record<string, unknown>
  onCall: () => void
  clock: MockClock
}

// The engine beneath the plugin: a file system in memory, a pane that can be refused, and a tool
// that answers as told.
function world(on: On, files: Record<string, string> = {}, opts: { isPlaced?: boolean } = {}): World {
  const w: World = { files: new Map(Object.entries(files)), opens: [], closes: [], result: { result: {} }, onCall: () => {}, clock: undefined as never }
  w.clock = mock.clock(on, { now: NOW })
  on('fs.exists', (_, e) => ({ value: w.files.has(e.path) }))
  on('fs.read', (_, e) => {
    const text = w.files.get(e.path)
    if (text === undefined) throw new Error(`ENOENT ${e.path}`)
    return { value: text }
  })
  on('session.surfaces', () => ({ value: ['terminal'] as never }))
  on('session.cwd', () => ({ value: CWD }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', (_, e) => {
    w.opens.push(e.id)
    return { value: opts.isPlaced === false ? { isPlaced: false, reason: 'no room' } : { isPlaced: true } }
  })
  on('ui.close', (_, e) => {
    w.closes.push(String(e.id))
    return { value: undefined }
  })
  on('ui.log', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  on('tool.call', () => {
    w.onCall()
    return w.result as never
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  return w
}

const start = ($: Engine) => $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })
const begin = ($: Engine, turnId: string) => $.turn.start({ text: 'go', turnId })
const finish = ($: Engine, turnId: string) =>
  $.turn.complete({ answer: 'done', durationMs: 1, isAborted: false, turnId, reason: 'answer' })
const edit = ($: Engine, path: string, from: string, to: string) =>
  $.tool.call({ tool: 'Edit', file_path: path, old_string: from, new_string: to } as never)
// The command waits 200 ms for the band to give up the keys before it opens the pane.
async function run($: Engine, w: World) {
  const ran = $.command.run({ command: 'nextc-replay', args: '', origin: { kind: 'composer' as const }, presentation: { isFullscreen: true, columns: 80 } })
  await w.clock.advance(200)
  return ran
}

const band = (surface: 'terminal' | 'desktop', props: Record<string, unknown> = {}) =>
  ({
    plugin: 'nextc-replay',
    component: 'AbovePrompt',
    surface,
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 14, bodyColumns: 80, scroll: { offset: 0, bodyRows: 14 }, view: {}, ...props },
  }) as never

const pane = (surface: 'terminal' | 'desktop') =>
  ({
    plugin: 'nextc-replay',
    component: 'Pane',
    requestId: 'replay',
    surface,
    props: { title: 'Replay Theater', isFocused: true, bodyColumns: 58, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
  }) as never

async function texts(ui: { findAll: (q: { type: string }) => Promise<{ text?: string }[]> }): Promise<string[]> {
  return (await ui.findAll({ type: 'Text' })).map((t) => t.text ?? '')
}

test('the hint shows after a turn with edits, on both surfaces, and hides when the next turn starts', { options: { hint: true } }, async ($, on) => {
  world(on)
  await start($)
  await begin($, 't1')
  await edit($, `${CWD}/a.ts`, 'one', 'two')
  await finish($, 't1')
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount(band(surface))
    expect((await texts(ui)).join('')).toContain('Replay: 1 edit (press r)')
    expect(await ui.find({ type: 'Button', text: /Replay/ })).toBeTruthy()
    await ui.unmount()
  }
  await begin($, 't2')
  const ui = await $.ui.mount(band('terminal'))
  expect((await texts(ui)).join('')).not.toContain('Replay')
  await ui.unmount()
})

test('with the hint option off (the default) no hint is drawn, and /nextc-replay still works', async ($, on) => {
  const w = world(on)
  await start($)
  await begin($, 't1')
  await edit($, `${CWD}/a.ts`, 'one', 'two')
  await finish($, 't1')
  const ui = await $.ui.mount(band('terminal'))
  expect((await texts(ui)).join('')).not.toContain('Replay')
  await ui.unmount()
  const ran = await run($, w)
  expect(ran.text).toBe('Replay Theater: 1 edit')
  expect(w.opens).toEqual(['replay'])
})

test("a subagent's edit during the turn is part of that turn's replay", async ($, on) => {
  const w = world(on)
  await start($)
  await begin($, 't1')
  await edit($, `${CWD}/a.ts`, 'one', 'two')
  await $.tool.call({ tool: 'Edit', file_path: `${CWD}/b.ts`, old_string: 'x', new_string: 'y', agentId: 'sub1' } as never)
  await finish($, 't1')
  expect((await run($, w)).text).toBe('Replay Theater: 2 edits')
})

test('/nextc-replay says so when nothing was edited', async ($, on) => {
  const w = world(on)
  await start($)
  const ran = await run($, w)
  expect(ran.text).toMatch(/no edits/)
  expect(w.opens).toEqual([])
})

test('a denied or failed edit is not recorded', async ($, on) => {
  const w = world(on)
  await start($)
  await begin($, 't1')
  w.result = { deny: 'no' }
  await edit($, `${CWD}/a.ts`, 'one', 'two')
  w.result = { result: {}, isError: true }
  await edit($, `${CWD}/a.ts`, 'one', 'two')
  await finish($, 't1')
  expect((await run($, w)).text).toMatch(/no edits/)
  await begin($, 't2')
  w.result = { result: {} }
  await edit($, `${CWD}/b.ts`, 'one', 'two')
  await finish($, 't2')
  expect((await run($, w)).text).toBe('Replay Theater: 1 edit')
})

test('a Write shows the diff against the text read before the call, and the pane draws on both surfaces', async ($, on) => {
  const w = world(on, { [`${CWD}/a.ts`]: 'keep\nold\n' })
  await start($)
  await begin($, 't1')
  // The call replaces the file: what was read before it is what the diff compares to.
  w.onCall = () => w.files.set(`${CWD}/a.ts`, 'keep\nnew\n')
  await $.tool.call({ tool: 'Write', file_path: `${CWD}/a.ts`, content: 'keep\nnew\n' } as never)
  await finish($, 't1')
  await run($, w)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount(pane(surface))
    const all = await texts(ui)
    expect(all).toContain('- old')
    expect(all).toContain('+ new')
    expect(all).toContain('a.ts')
    expect(all.join('|')).toContain('rewrite')
    await ui.unmount()
  }
})

test('control, bidi and zero-width characters in an edited line are not drawn', async ($, on) => {
  const w = world(on)
  await start($)
  await begin($, 't1')
  await edit($, `${CWD}/a.ts`, 'one', 'tw\u001b[31mo\u202eevil\u200bgone\u2066x')
  await finish($, 't1')
  await run($, w)
  const ui = await $.ui.mount(pane('terminal'))
  const all = (await texts(ui)).join('|')
  expect(all).toContain('+ tw [31mo evil gone x')
  expect(all).not.toMatch(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/)
  await ui.unmount()
})

test('a stored step holds at most 12 drawn lines and counts the whole diff; the buttons step through', async ($, on) => {
  const w = world(on)
  await start($)
  await begin($, 't1')
  const many = Array.from({ length: 40 }, (_, i) => `line ${i}`).join('\n')
  await edit($, `${CWD}/big.ts`, '', many)
  await edit($, `${CWD}/small.ts`, 'a', 'b')
  await finish($, 't1')
  await run($, w)
  const ui = await $.ui.mount(pane('terminal'))
  const first = await texts(ui)
  expect(first.filter((t) => /^\+ line/.test(t)).length).toBe(12)
  expect(first).toContain('+40')
  expect(first).toContain('  … 28 more lines')
  await ui.press({ key: 'next' })
  expect(await texts(ui)).toContain('small.ts')
  await ui.press({ key: 'prev' })
  expect(await texts(ui)).toContain('big.ts')
  await ui.unmount()
})

test('with no room for a pane the replay draws in the band, and Close hands the band back', async ($, on) => {
  const w = world(on, {}, { isPlaced: false })
  await start($)
  await begin($, 't1')
  await edit($, `${CWD}/a.ts`, 'one', 'two')
  await finish($, 't1')
  await run($, w)
  const ui = await $.ui.mount(band('terminal'))
  expect((await texts(ui)).join('|')).toContain('Replay Theater')
  expect(await texts(ui)).toContain('+ two')
  await ui.press({ key: 'close' })
  expect(w.closes).toEqual([])
  await ui.unmount()
  const after = await $.ui.mount(band('terminal'))
  expect((await texts(after)).join('')).not.toContain('Replay Theater')
  await after.unmount()
})

test('a survey holds the band: the hook passes it on', { options: { hint: true } }, async ($, on) => {
  world(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  await start($)
  await begin($, 't1')
  await edit($, `${CWD}/a.ts`, 'one', 'two')
  await finish($, 't1')
  const ui = await $.ui.mount(band('terminal', { hasSurvey: true }))
  expect(await texts(ui)).toEqual(['engine'])
  await ui.unmount()
})

test('clearing the conversation drops the replay', async ($, on) => {
  const w = world(on)
  await start($)
  await begin($, 't1')
  await edit($, `${CWD}/a.ts`, 'one', 'two')
  await finish($, 't1')
  await $.session.end({ reason: 'clear', sessionId: 's', resume: { id: 's' } as never })
  expect((await run($, w)).text).toMatch(/no edits/)
})
