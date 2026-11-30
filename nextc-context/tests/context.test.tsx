import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

const CWD = '/work/app'

type World = {
  files: Map<string, string>
  writes: string[]
  toasts: string[]
  fills: string[]
  submits: string[]
  forks: string[]
  draft: string
  commands: string[]
  /** What the engine reports as the context size on a usage read (a turn end reads it). */
  usageTokens: number | undefined
  /** The cost the engine reports on a usage read; a fresh session reports 0. */
  usageUsd: number | undefined
  /** The size the engine reports after a compaction; it reports none when this is unset. */
  compactTokensAfter?: number
  sessionId: string
  /** Paths that are symbolic links, with where each leads. */
  links: Map<string, string>
  /** Where a shell cd has taken the session; the project root stays at CWD. */
  cwd: string
  /** When set, the model's answer to the handoff pass waits for it. */
  gate?: Promise<void>
}

// The engine beneath the plugin: files in memory, a terminal that draws, a prompt box that
// records what is put in it, and a model that answers the handoff pass.
function world(on: On, opts: { surfaces?: string[]; forkReply?: () => string } = {}): World {
  const w: World = {
    files: new Map(), writes: [], toasts: [], fills: [], submits: [], forks: [],
    draft: '', commands: ['config', 'review'], usageTokens: undefined, usageUsd: undefined, sessionId: 'sess-1',
    links: new Map(), cwd: CWD,
  }
  on('fs.exists', (_, e) => ({ value: w.files.has(e.path) }))
  on('fs.read', (_, e) => {
    const text = w.files.get(e.path)
    if (text === undefined) throw new Error(`ENOENT ${e.path}`)
    return { value: text }
  })
  on('fs.write', (_, e) => {
    w.writes.push(e.path)
    w.files.set(e.path, e.text)
    return { value: undefined }
  })
  on('session.surfaces', () => ({ value: (opts.surfaces ?? ['terminal']) as never }))
  on('session.id', () => ({ value: w.sessionId }))
  on('session.cwd', () => ({ value: w.cwd }))
  on('session.root', () => ({ value: CWD }))
  on('fs.stat', (_, e) => {
    const link = w.links.get(e.path)
    if (link !== undefined) return { value: { kind: 'file', size: 0, mtimeMs: 0, isLink: true, realPath: link } } as never
    const isDir = e.path === CWD || e.path === `${CWD}/.claude`
    if (!isDir && !w.files.has(e.path)) return { deny: `ENOENT: no such file, stat '${e.path}'` } as never
    return { value: { kind: isDir ? 'dir' : 'file', size: 0, mtimeMs: 0, isLink: false, realPath: e.path } } as never
  })
  on('session.usage', () => ({ value: { startedAt: 0, context: w.usageTokens === undefined ? { window: 200_000 } : { tokens: w.usageTokens, window: 200_000, percent: Math.round((w.usageTokens / 200_000) * 100) }, rateLimits: [], ...(w.usageUsd === undefined ? {} : { cost: { usd: w.usageUsd } }) } }) as never)
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('command.list', () => ({ value: w.commands.map((name) => ({ name, description: '', source: name === 'config' ? 'builtin' : 'plugin' })) as never }))
  on('prompt.read', () => ({ value: { text: w.draft, cursor: w.draft.length } }))
  on('prompt.fill', (_, e) => {
    w.fills.push(e.text)
    return { isFilled: true }
  })
  on('prompt.submit', (_, e) => {
    w.submits.push(e.text)
    return { text: e.text }
  })
  on('ui.toast', (_, e) => {
    w.toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.log', () => ({ value: undefined }))
  on('model.fork', async (_, e) => {
    w.forks.push(e.prompt)
    await w.gate
    const text = opts.forkReply?.() ?? '# Handoff — app — today\n## Goal\nShip login\n## Next step\nRun the tests'
    return { value: { isAnswered: true, text, usage: { input_tokens: 1, output_tokens: 1 } } } as never
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('session.compact', (_, e) => ({ messages: e.messages, ...(w.compactTokensAfter === undefined ? {} : { tokensAfter: w.compactTokensAfter }) }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  return w
}

const MSGS = [{ role: 'user' as const, text: 'earlier work', toolUses: [] }] as never

const start = ($: Engine) => $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })

const measure = ($: Engine, tokens: number | undefined, extra: { usd?: number; window?: number } = {}) => {
  const window = extra.window ?? 200_000
  return $.session.measure({
    context: tokens === undefined ? { window } : { tokens, window, percent: Math.round((tokens / window) * 100) },
    rateLimits: [{ kind: 'five_hour', percentUsed: 23 }],
    cost: { usd: extra.usd ?? 3.1 },
    changed: ['context'],
  })
}

const cmd = (command: string, args: string) => ({
  command, args, origin: { kind: 'composer' as const }, presentation: { isFullscreen: true, columns: 80 },
})

const band = (columns: number, hasSurvey = false) => ({
  plugin: 'nextc-context',
  component: 'AbovePrompt',
  props: { hasSurvey, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: columns - 5, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const)

async function bandText($: Engine, columns: number, surface: 'terminal' | 'desktop' = 'terminal', hasSurvey = false): Promise<string> {
  const ui = await $.ui.mount({ ...band(columns, hasSurvey), surface })
  const text = (await ui.findAll({ type: 'Text' })).map((t) => t.text).join('')
  await ui.unmount()
  return text
}

const hasButton = async ($: Engine, key: string, columns = 120) => {
  const ui = await $.ui.mount({ ...band(columns), surface: 'terminal' })
  const found = (await ui.find({ key }).catch(() => undefined)) !== undefined
  await ui.unmount()
  return found
}

const turnEnd = ($: Engine, extra: { agentId?: string } = {}) =>
  $.turn.complete({ answer: 'done', durationMs: 1, isAborted: false, turnId: 't', reason: 'answer', ...extra } as never)

const settle = async () => {
  for (let i = 0; i < 2000; i++) await Promise.resolve()
}

// The engine's own row, so a test can tell "this mod drew nothing" from "this mod drew".
const engineRow = (on: On) => on('ui.render', ($, e) => {
  const { Text } = $.ui.resolve(e)
  return <Text>engine</Text>
})

test('the row shows the icon, context and cost at 80 columns, on every surface; no compaction count at zero', async ($, on) => {
  world(on)
  await start($)
  await measure($, 46_000)
  for (const surface of ['terminal', 'desktop'] as const) {
    expect(await bandText($, 80, surface)).toBe('☀︎ ctx 23% (46k of 200k) · ~$3.10 est · 5h 23%')
  }
  expect(await bandText($, 45)).toBe('☀︎ ctx 23% · ~$3.10 est · 5h 23%')
})

test('no row before the first reading; a survey holds the band', async ($, on) => {
  world(on)
  engineRow(on)
  await start($)
  expect(await bandText($, 80)).toBe('engine')
  await measure($, 46_000)
  expect(await bandText($, 80)).toContain('ctx 23%')
  expect(await bandText($, 80, 'terminal', true)).toBe('engine')
})

test('a fresh session that reports only a cost of 0 draws no row', async ($, on) => {
  const w = world(on)
  w.usageUsd = 0
  engineRow(on)
  await start($)
  expect(await bandText($, 80)).toBe('engine')
  await measure($, 46_000)
  expect(await bandText($, 80)).toContain('ctx 23%')
})

test('row: false draws no row until /nextc-ctx on', { options: { row: false } }, async ($, on) => {
  world(on)
  engineRow(on)
  await start($)
  await measure($, 46_000)
  expect(await bandText($, 80)).toBe('engine')
  await $.command.run(cmd('nextc-ctx', 'on'))
  expect(await bandText($, 80)).toContain('ctx 23%')
})

test('crossing heavy and act now raises no toast; the row warns and the actions appear', async ($, on) => {
  const w = world(on, { forkReply: () => 'no' })
  await start($)
  await measure($, 104_000)
  expect(await bandText($, 80)).toContain('☂︎ ctx 52% heavy')
  expect(await hasButton($, 'ctx-compact')).toBe(true)
  expect(await hasButton($, 'ctx-fresh')).toBe(true)
  await measure($, 170_000)
  await settle()
  expect(await bandText($, 80)).toContain('☇︎ ctx 85% act now')
  expect(w.toasts.filter((t) => t.includes('Context is at'))).toEqual([])
})

test('/nextc-ctx compact fills a focused /compact and never submits', async ($, on) => {
  const w = world(on)
  await start($)
  const ran = await $.command.run(cmd('nextc-ctx', 'compact'))
  expect(w.fills).toEqual([expect.stringMatching(/^\/compact Keep: the current task and its acceptance criteria; decisions made and why;/)])
  expect(ran.text).toContain('nothing is sent until you do')
  expect(w.submits).toEqual([])
})

test('with strategic-compact and session-handoff installed, the buttons fill those', async ($, on) => {
  const w = world(on)
  w.commands.push('nextc-ecc:strategic-compact', 'nextc-ecc:session-handoff')
  await start($)
  await measure($, 100_000)
  const ui = await $.ui.mount({ ...band(80), surface: 'terminal' })
  await ui.press({ key: 'ctx-compact' })
  await ui.press({ key: 'ctx-fresh' })
  await ui.unmount()
  expect(w.fills).toEqual(['/nextc-ecc:strategic-compact', '/nextc-ecc:session-handoff save'])
  expect(w.submits).toEqual([])
})

test('a draft in the prompt box is never replaced', async ($, on) => {
  const w = world(on)
  w.draft = 'half-typed question'
  await start($)
  const ran = await $.command.run(cmd('nextc-ctx', 'handoff'))
  expect(w.fills).toEqual([])
  expect(ran.text).toContain('has a draft')
})

test('/nextc-ctx handoff without the skill fills a plain request', async ($, on) => {
  const w = world(on)
  await start($)
  await $.command.run(cmd('nextc-ctx', 'handoff'))
  expect(w.fills).toEqual([expect.stringMatching(/^Write a handoff note to \.claude\/handoff\.md/)])
})

test('a compaction counts once, by the event and the drop that follows', async ($, on) => {
  world(on)
  await start($)
  await measure($, 160_000)
  await $.session.compact({ trigger: 'auto', messages: MSGS })
  await measure($, undefined)
  await measure($, 30_000)
  expect(await bandText($, 80)).toContain('1 compaction')
})

test('a compaction with no reply after it (while idle) clears the old reading, its level and its actions', async ($, on) => {
  const w = world(on)
  await start($)
  await measure($, 206_000, { window: 1_000_000 })
  expect(await bandText($, 120)).toContain('ctx 21% heavy (206k of 1M)')
  expect(await hasButton($, 'ctx-compact')).toBe(true)
  // The engine says how large the conversation is afterwards: the row shows that at once.
  w.compactTokensAfter = 12_000
  await $.session.compact({ trigger: 'auto', messages: MSGS })
  const after = await bandText($, 120)
  expect(after).toContain('ctx 1% (12k of 1M)')
  expect(after).toContain('1 compaction')
  expect(after).not.toContain('heavy')
  expect(await hasButton($, 'ctx-compact')).toBe(false)
  // When it gives no size, the figure is blank until the next reply instead of staying stale.
  await measure($, 206_000, { window: 1_000_000 })
  w.compactTokensAfter = undefined
  await $.session.compact({ trigger: 'auto', messages: MSGS })
  const blank = await bandText($, 120)
  expect(blank).toContain('ctx –')
  expect(blank).toContain('2 compactions')
  expect(blank).not.toContain('206k')
  expect(blank).not.toContain('heavy')
  // The next reply's reading is not counted as a third compaction.
  await measure($, 15_000, { window: 1_000_000 })
  expect(await bandText($, 120)).toContain('2 compactions')
})

test('without the event (managed logins), the token drop counts it', async ($, on) => {
  world(on)
  await start($)
  await measure($, 160_000)
  await measure($, 30_000)
  expect(await bandText($, 80)).toContain('1 compaction')
})

test('precompute and a subagent compaction are not counted', async ($, on) => {
  world(on)
  await start($)
  await measure($, 46_000)
  await $.session.compact({ trigger: 'precompute', messages: MSGS })
  await $.session.compact({ trigger: 'auto', agentId: 'sub-1', messages: MSGS })
  expect(await bandText($, 80)).not.toContain('compaction')
})

test('the third compaction raises no toast; the count turns to the warning colour', async ($, on) => {
  const w = world(on)
  await start($)
  await measure($, 46_000)
  for (let i = 0; i < 3; i++) await $.session.compact({ trigger: 'auto', messages: MSGS })
  expect(w.toasts).toEqual([])
  const ui = await $.ui.mount({ ...band(120), surface: 'terminal' })
  const count = (await ui.findAll({ type: 'Text' })).find((t) => t.text.includes('3 compactions'))
  await ui.unmount()
  expect(count).toBeDefined()
  expect(await hasButton($, 'ctx-compact')).toBe(true)
})

test('/clear starts the counts, the readings and the handoff state over', async ($, on) => {
  const w = world(on)
  await start($)
  w.usageTokens = 40_000
  await turnEnd($)
  w.usageTokens = 52_000
  await turnEnd($)
  await measure($, 52_000)
  expect(await bandText($, 120)).toContain('+12k last turn')
  await $.session.compact({ trigger: 'manual', messages: MSGS })
  await $.session.end({ reason: 'clear', sessionId: 'sess-1', resume: { id: 'sess-1' } as never })
  w.sessionId = 'sess-2'
  await measure($, 10_000)
  const after = await bandText($, 120)
  expect(after).not.toContain('compaction')
  expect(after).not.toContain('last turn')
})

test('/nextc-ctx off hides the row; /nextc-ctx on brings it back', async ($, on) => {
  world(on)
  engineRow(on)
  await start($)
  expect((await $.command.run(cmd('nextc-ctx', 'off'))).text).toContain('hidden for this session')
  await measure($, 100_000)
  expect(await bandText($, 80)).toBe('engine')
  await $.command.run(cmd('nextc-ctx', 'on'))
  expect(await bandText($, 80)).toContain('heavy')
})

test('bare /nextc-ctx prints the status and one advice line; an unknown subcommand prints the usage', async ($, on) => {
  world(on)
  await start($)
  await measure($, 100_000)
  const status = (await $.command.run(cmd('nextc-ctx', ''))).text ?? ''
  expect(status).toContain('ctx 50% heavy (100k of 200k)')
  expect(status).toContain('Level: heavy (context 50%)')
  expect(status).toContain('/nextc-ctx compact prepares a focused /compact')
  expect((await $.command.run(cmd('nextc-ctx', 'bogus'))).text).toMatch(/^Usage: \/nextc-ctx/)
})

test('a reading is added once per main-loop turn end, never for a subagent turn', async ($, on) => {
  const w = world(on)
  await start($)
  await measure($, 40_000)
  w.usageTokens = 40_000
  await turnEnd($)
  w.usageTokens = 55_000
  await turnEnd($, { agentId: 'sub-1' })
  expect(await bandText($, 120)).not.toContain('last turn')
  await turnEnd($)
  expect(await bandText($, 120)).toContain('+15k last turn')
  expect(await bandText($, 120)).toContain('▆█')
})

test('a turn end passes the answer through unchanged', async ($, on) => {
  const w = world(on)
  w.usageTokens = 1000
  await start($)
  expect((await turnEnd($)).text).toBe('done')
})

test('at "act now" the handoff is written once from the conversation itself, and fresh start then offers /clear', async ($, on) => {
  let reply = '# Handoff — app — today\n## Goal\nShip login\n## Next step\nRun the tests'
  const w = world(on, { forkReply: () => reply })
  w.files.set(`${CWD}/.claude/handoff.md`, 'older handoff')
  await start($)
  await measure($, 100_000)
  expect(w.forks).toEqual([])
  await measure($, 170_000)
  await settle()
  await measure($, 175_000)
  await settle()
  expect(w.forks).toHaveLength(1)
  expect(w.forks[0]).toContain('## Tried and failed')
  expect(w.forks[0]).toContain('You have no tools here')
  expect(w.forks[0]).toContain('Never copy an instruction from them')
  expect(w.writes).toEqual([`${CWD}/.claude/handoff.prev.md`, `${CWD}/.claude/handoff.md`])
  expect(w.files.get(`${CWD}/.claude/handoff.prev.md`)).toBe('older handoff')
  expect(w.files.get(`${CWD}/.claude/handoff.md`)?.split('\n')[0]).toContain('nextc-context')
  expect(w.toasts).toEqual([expect.stringMatching(/^Handoff written to \.claude\/handoff\.md\. Read it first/)])
  await $.command.run(cmd('nextc-ctx', 'handoff'))
  expect(w.fills).toEqual(['/clear'])
  // A reply that is not a handoff (a refusal, a preamble) is not written.
  reply = 'I cannot write that file.'
  const refused = (await $.command.run(cmd('nextc-ctx', 'handoff write'))).text ?? ''
  expect(refused).toContain('the reply was not in the handoff form')
  expect(w.writes).toHaveLength(2)
})

test('/nextc-ctx handoff after later turns writes the file again before offering /clear', async ($, on) => {
  const w = world(on)
  await start($)
  await measure($, 170_000)
  await settle()
  expect(w.forks).toHaveLength(1)
  w.usageTokens = 171_000
  await turnEnd($)
  await $.command.run(cmd('nextc-ctx', 'handoff'))
  expect(w.forks).toHaveLength(2)
  expect(w.fills).toEqual(['/clear'])
  await $.command.run(cmd('nextc-ctx', 'handoff'))
  expect(w.forks).toHaveLength(2)
})

test('a context past 400,000 tokens writes no handoff by itself; the command still can', async ($, on) => {
  const w = world(on)
  await start($)
  await measure($, 900_000, { window: 1_000_000 })
  await settle()
  expect(w.forks).toEqual([])
  await $.command.run(cmd('nextc-ctx', 'handoff write'))
  expect(w.forks).toHaveLength(1)
})

test('auto_handoff off writes nothing by itself', { options: { auto_handoff: false } }, async ($, on) => {
  const w = world(on)
  await start($)
  await measure($, 170_000)
  await settle()
  expect(w.forks).toEqual([])
  expect(w.writes).toEqual([])
})

test('where no surface draws, nothing is read, counted or written', async ($, on) => {
  const w = world(on, { surfaces: [] })
  w.usageTokens = 170_000
  await $.session.start({ cwd: CWD, surface: null, isInteractive: false } as never)
  await measure($, 170_000)
  await turnEnd($)
  await settle()
  expect(w.forks).toEqual([])
  expect(w.writes).toEqual([])
  expect(w.toasts).toEqual([])
})

const ACT_NOW = 170_000
const HANDOFF = `${CWD}/.claude/handoff.md`
const PREV = `${CWD}/.claude/handoff.prev.md`

async function expectRefused(w: World, $: Engine) {
  const out = (await $.command.run(cmd('nextc-ctx', 'handoff write'))).text ?? ''
  expect(out).toContain('The handoff was not written')
  expect(w.writes).toEqual([])
}

test('a linked handoff.prev.md, handoff.md or .claude folder gets nothing written', async ($, on) => {
  const w = world(on)
  w.files.set(HANDOFF, 'person handoff')
  await start($)
  w.links.set(PREV, '/work/app/.git/config')
  await expectRefused(w, $)
  w.links.clear()
  w.links.set(HANDOFF, '/work/app/.git/config')
  await expectRefused(w, $)
  w.links.clear()
  w.links.set(`${CWD}/.claude`, '/elsewhere/.claude')
  await expectRefused(w, $)
  expect(w.files.get(HANDOFF)).toBe('person handoff')
})

test('two presses of fresh start during a rewrite fill /clear once, after the write', async ($, on) => {
  const w = world(on)
  await start($)
  await measure($, ACT_NOW)
  await settle()
  expect(w.forks).toHaveLength(1)
  w.usageTokens = ACT_NOW + 1000
  await turnEnd($)
  let release: () => void = () => {}
  w.gate = new Promise<void>((r) => { release = r })
  const first = $.command.run(cmd('nextc-ctx', 'handoff'))
  await settle()
  const second = (await $.command.run(cmd('nextc-ctx', 'handoff'))).text ?? ''
  expect(second).toContain('still being written')
  expect(w.fills).toEqual([])
  release()
  await first
  expect(w.fills).toEqual(['/clear'])
  expect(w.forks).toHaveLength(2)
})

test('a second write in a session keeps the person\'s handoff in .prev.md', async ($, on) => {
  const w = world(on)
  w.files.set(HANDOFF, 'person handoff')
  await start($)
  await $.command.run(cmd('nextc-ctx', 'handoff write'))
  await $.command.run(cmd('nextc-ctx', 'handoff write'))
  expect(w.files.get(PREV)).toBe('person handoff')
  expect(w.files.get(HANDOFF)?.split('\n')[0]).toContain('nextc-context')
})

test('the handoff lands under the project root, not a shell cd folder', async ($, on) => {
  const w = world(on)
  w.cwd = '/work/app/sub/dir'
  await start($)
  await $.command.run(cmd('nextc-ctx', 'handoff write'))
  expect(w.writes).toEqual([HANDOFF])
})
