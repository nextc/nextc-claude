import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { MockClock } from 'claude-code/testing'
import type { On } from 'claude-code'

const HOME = '/home/tester'
const CWD = '/work/app'
const NOW = Date.parse('2026-11-16T10:00:00Z')

type Files = Record<string, { text: string; mtimeMs: number }>
type World = {
  files: Map<string, { text: string; mtimeMs: number }>
  reads: string[]
  writes: string[]
  toasts: string[]
  opens: string[]
  sounds: string[]
  timers: string[]
  agents: { status: string }[]
  clock: MockClock
}

// The engine beneath the plugin: files in memory with their own times, a terminal that draws
// and a clock that moves only when told.
function world(on: On, files: Files = {}, opts: { surfaces?: string[]; clock?: boolean; isPlaced?: boolean } = {}): World {
  const w: World = {
    files: new Map(Object.entries(files)), reads: [], writes: [], toasts: [], opens: [], sounds: [], timers: [], agents: [], clock: undefined as never,
  }
  const childrenOf = (dir: string) => {
    const names = new Map<string, { kind: 'file' | 'dir'; mtimeMs: number }>()
    for (const [p, f] of w.files) {
      if (!p.startsWith(`${dir}/`)) continue
      const [head, ...more] = p.slice(dir.length + 1).split('/')
      names.set(head!, more.length > 0 ? { kind: 'dir', mtimeMs: 0 } : { kind: 'file', mtimeMs: f.mtimeMs })
    }
    return names
  }
  if (opts.clock !== false) w.clock = mock.clock(on, { now: NOW })
  mock.env(on, { HOME })
  on('fs.list', (_, e) => {
    const names = childrenOf(e.path)
    if (names.size === 0) throw new Error(`ENOENT ${e.path}`)
    return { value: [...names].map(([name, x]) => ({ name, kind: x.kind, size: 1, mtimeMs: x.mtimeMs, isLink: false })) }
  })
  on('fs.read', (_, e) => {
    w.reads.push(e.path)
    const f = w.files.get(e.path)
    if (f === undefined) throw new Error(`ENOENT ${e.path}`)
    return { value: f.text }
  })
  on('fs.exists', (_, e) => ({ value: w.files.has(e.path) || childrenOf(e.path).size > 0 }))
  on('fs.stat', (_, e) => {
    const f = w.files.get(e.path)
    if (f !== undefined) return { value: { kind: 'file', size: f.text.length, mtimeMs: f.mtimeMs, isLink: false } }
    if (childrenOf(e.path).size > 0) return { value: { kind: 'dir', size: 0, mtimeMs: NOW, isLink: false } }
    throw new Error(`ENOENT ${e.path}`)
  })
  on('fs.write', (_, e) => {
    w.writes.push(e.path)
    return { value: undefined }
  })
  on('session.surfaces', () => ({ value: (opts.surfaces ?? ['terminal']) as never }))
  on('session.cwd', () => ({ value: CWD }))
  on('agent.list', () => ({ value: w.agents.map((a, i) => ({ id: `a${i}`, description: 'd', type: 'Explore', ...a })) as never }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', (_, e) => {
    w.opens.push(e.id)
    return { value: opts.isPlaced === false ? { isPlaced: false, reason: 'no room' } : { isPlaced: true } }
  })
  on('ui.close', () => ({ value: undefined }))
  on('ui.panes', () => ({ value: [] }))
  on('ui.toast', (_, e) => {
    w.toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.log', () => ({ value: undefined }))
  on('audio.play', (_, e) => {
    w.sounds.push((e.clip as { asset?: string }).asset ?? '?')
    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  return w
}

const start = ($: Engine) => $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })

const cmd = (command: string, args: string) => ({
  command, args, origin: { kind: 'composer' as const }, presentation: { isFullscreen: true, columns: 80 },
})

const band = (columns: number) => ({
  plugin: 'nextc-runs',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: columns - 5, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const)

async function bandText($: Engine, columns: number, surface: 'terminal' | 'desktop' = 'terminal'): Promise<string> {
  const ui = await $.ui.mount({ ...band(columns), surface })
  const text = (await ui.findAll({ type: 'Text' })).map((t) => t.text).join('')
  await ui.unmount()
  return text
}

const BUILDLOG = [
  '# Build Log', '',
  '## Build #52 — 1.4.0+52 (2026-11-16 09:40)', '',
  '- **Platforms:** ios',
  '- **Mode:** release',
  '- **iOS lane:** release_testflight',
  '- **Status:** in progress',
  '- **Built:** ios ok (45.1 MiB)',
  '- **Uploaded:** no',
  '- **Distributed:** none', '',
].join('\n')

const BUILD_FILES: Files = {
  [`${CWD}/docs/buildlog.md`]: { text: BUILDLOG, mtimeMs: NOW - 600_000 },
  [`${CWD}/build/logs/ios-release_testflight.log`]: { text: 'x', mtimeMs: NOW - 180_000 },
  [`${CWD}/build/logs/whatsnew.txt`]: { text: '- Faster sync', mtimeMs: NOW - 900_000 },
}

const EXPLORE_FILES: Files = {
  [`${CWD}/docs/explore/state.json`]: {
    text: JSON.stringify({ version: 1, mode: 'default', updated_at: new Date(NOW - 30_000).toISOString(), stages: { intake: { status: 'done' }, 'prior-art': { status: 'done' }, demand: { status: 'running' } }, log: [] }),
    mtimeMs: NOW - 30_000,
  },
  [`${CWD}/docs/explore/evidence/_index.json`]: {
    text: JSON.stringify({ counts: { total: 42, invalid: 0 }, empty_required: [], verification: { present: false } }),
    mtimeMs: NOW - 40_000,
  },
}

const BUILD_ROW = 'build ios · uploading? quiet 3m · 1.4.0+52'
const FINISHED = (mtimeMs: number) => ({ text: BUILDLOG.replace('in progress', 'success'), mtimeMs })

test('a live build appears in the row after the first scan, its quiet time from the log', async ($, on) => {
  const w = world(on, BUILD_FILES)
  await start($)
  await w.clock.advance(1_000)
  expect(await bandText($, 80)).toBe(BUILD_ROW)
  expect(await bandText($, 160, 'desktop')).toBe(BUILD_ROW)
  // Logs are only stat'ed; the buildlog is read once and then only when it changes.
  expect(w.reads.filter((p) => p.includes('/build/logs/'))).toEqual([])
  await w.clock.advance(15_000)
  expect(w.reads.filter((p) => p.endsWith('buildlog.md'))).toHaveLength(1)
})

test('with no live run the band draws nothing', async ($, on) => {
  const w = world(on, {})
  await start($)
  await w.clock.advance(2_000)
  expect(await bandText($, 160)).toBe('')
})

test('a quiet build turns stale with the warning accent, and the scan keeps going', async ($, on) => {
  const w = world(on, BUILD_FILES)
  await start($)
  await w.clock.advance(1_000)
  await w.clock.advance(25 * 60_000)
  const ui = await $.ui.mount({ ...band(160), surface: 'terminal' })
  const warn = await ui.find({ type: 'Text', text: /build ios · uploading\? quiet 2\dm/ })
  expect(warn?.props.color).toBe('warning')
  await ui.unmount()
})

test('a finished build shows its outcome once, then drops out; its end raises one notice', async ($, on) => {
  const w = world(on, BUILD_FILES)
  await start($)
  await w.clock.advance(1_000)
  w.files.set(`${CWD}/docs/buildlog.md`, FINISHED(NOW + 2_000))
  await w.clock.advance(15_000)
  expect(await bandText($, 160)).toBe('build 1.4.0+52 · success')
  expect(w.toasts).toHaveLength(1)
  expect(w.toasts[0]).toMatch(/: finished\.$/)
  expect(w.sounds).toEqual(['sounds/done.wav'])
  await w.clock.advance(4 * 60_000)
  expect(await bandText($, 160)).toBe('')
  expect(w.toasts).toHaveLength(1)
})

test('/nextc-runs lists what the scan sees; /nextc-runs watch opens a read-only pane', async ($, on) => {
  const w = world(on, { ...BUILD_FILES, ...EXPLORE_FILES })
  await start($)
  const listed = (await $.command.run(cmd('nextc-runs', ''))).text ?? ''
  expect(listed).toContain('build    running  build ios · uploading? quiet 3m · 1.4.0+52')
  expect(listed).toContain('explore  running  explore · demand · 2 done')
  expect(listed).toContain('/nextc-runs watch <kind>')
  expect((await $.command.run(cmd('nextc-runs', 'watch explore'))).text).toBe('Watching explore in a pane.')
  expect(w.opens).toEqual(['runs-project'])
  const pane = await $.ui.mount({
    plugin: 'nextc-runs', component: 'Pane', requestId: 'runs-project', surface: 'terminal',
    props: { title: 'explore', isFocused: false, bodyColumns: 70, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
  })
  expect((await pane.find({ type: 'Text', text: /^evidence/ }))?.text).toContain('42 records')
  expect(await pane.find({ key: 'stop' })).toBeUndefined()
  expect(await pane.find({ key: 'close' })).toBeUndefined()
  await pane.press({ key: 'collapse' })
  expect(await pane.find({ type: 'Text', text: /^evidence/ })).toBeUndefined()
  await pane.press({ key: 'expand' })
  expect((await pane.find({ type: 'Text', text: /^evidence/ }))?.text).toContain('42 records')
  await pane.unmount()
  expect(w.writes).toEqual([])
  expect((await $.command.run(cmd('nextc-runs', 'watch nonsense'))).text).toContain('is not a run kind')
  expect((await $.command.run(cmd('nextc-runs', 'off'))).text).toBe('Project run pane closed.')
  expect((await $.command.run(cmd('nextc-runs', 'bogus'))).text).toContain('Usage: /nextc-runs')
})

test('/nextc-runs watch with no project run says why no pane opened', async ($, on) => {
  const w = world(on, {})
  await start($)
  const text = (await $.command.run(cmd('nextc-runs', 'watch'))).text ?? ''
  expect(text).toContain('Nothing to watch, so no pane was opened.')
  expect(text).toContain('/nextc-autopilot-watch')
  expect(w.opens).toEqual([])
})

test('without room for a pane, /nextc-runs watch answers with the run as text', async ($, on) => {
  const w = world(on, BUILD_FILES, { isPlaced: false })
  await start($)
  const text = (await $.command.run(cmd('nextc-runs', 'watch'))).text ?? ''
  expect(text).toContain('No room for a pane in this window')
  expect(text).toContain('build 1.4.0+52 (running)')
  void w
})

test('a run that starts opens no pane by itself, and no toast either', async ($, on) => {
  const w = world(on, {})
  await start($)
  await bandText($, 160)
  await w.clock.advance(1_000)
  for (const [path, file] of Object.entries(BUILD_FILES)) w.files.set(path, file as never)
  await w.clock.advance(60_000)
  expect(await bandText($, 160)).toContain('build ios · uploading?')
  expect(w.opens).toEqual([])
  expect(w.toasts).toEqual([])
})

test('two live runs share one segment in the row', async ($, on) => {
  const w = world(on, { ...BUILD_FILES, ...EXPLORE_FILES })
  await start($)
  await w.clock.advance(1_000)
  expect(await bandText($, 120)).toBe('2 runs live · /nextc-runs')
})

test('an idea-explore folder is found; a hidden or odd folder name is never joined to a path', async ($, on) => {
  const st = EXPLORE_FILES[`${CWD}/docs/explore/state.json`]!
  const w = world(on, {
    [`${CWD}/docs/idea-explorations/2026-pricing/state.json`]: st,
    [`${CWD}/docs/idea-explorations/.secret/state.json`]: st,
  })
  await start($)
  expect((await $.command.run(cmd('nextc-runs', ''))).text).toContain('idea 2026-pricing · demand · 2 done')
  expect(w.reads.some((p) => p.includes('.secret'))).toBe(false)
})

test('the scan stops when the band is collapsed and no run pane is open', async ($, on) => {
  const w = world(on, BUILD_FILES)
  await start($)
  await w.clock.advance(1_000)
  const ui = await $.ui.mount({ ...band(160), props: { ...band(160).props, isCollapsed: true }, surface: 'terminal' })
  await ui.unmount()
  const statsBefore = w.reads.length
  await w.clock.advance(120_000)
  await w.clock.advance(120_000)
  expect(w.reads.length).toBe(statsBefore)
})

test('with no surface, nothing is read and no timer starts', async ($, on) => {
  const w = world(on, BUILD_FILES, { surfaces: [], clock: false })
  on('clock.now', () => ({ value: NOW }))
  on('clock.after', () => {
    w.timers.push('after')
    return new Promise(() => {})
  })
  on('clock.every', () => {
    w.timers.push('every')
    return new Promise(() => {})
  })
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await $.session.start({ cwd: CWD, surface: null, isInteractive: false })
  await $.turn.complete({ answer: 'x', durationMs: 300_000, isAborted: false, turnId: 't1', reason: 'answer' })
  expect(w.timers).toEqual([])
  expect(w.reads).toEqual([])
  expect(w.toasts).toEqual([])
  expect(w.sounds).toEqual([])
})

test('/clear drops the project runs, the build stamps and the timers', async ($, on) => {
  const w = world(on, BUILD_FILES)
  on('tool.call', () => ({ result: {} }))
  await start($)
  await w.clock.advance(1_000)
  expect(await bandText($, 160)).toBe(BUILD_ROW)
  await $.session.end({ reason: 'clear', sessionId: 's1' } as never)
  expect(await bandText($, 160)).toBe('')
  const reads = w.reads.length
  await w.clock.advance(30_000)
  expect(w.reads.length).toBe(reads)
})

// ─── done notice ─────────────────────────────────────────────────────

const turn = ($: Engine, id: string, durationMs: number, extra: Record<string, unknown> = {}) =>
  $.turn.complete({ answer: 'x', durationMs, isAborted: false, turnId: id, reason: 'answer', ...extra } as never)

test('a long turn toasts and chimes once; a short, aborted or failed one does not', async ($, on) => {
  const w = world(on, {})
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await start($)
  await turn($, 't1', 5_000)
  await turn($, 't2', 300_000, { isAborted: true })
  expect(w.toasts).toEqual([])
  await turn($, 't3', 130_000)
  await turn($, 't4', 130_000)
  await turn($, 't5', 130_000, { reason: 'error' })
  expect(w.toasts).toEqual(['Turn finished after 2m 10s.'])
  expect(w.sounds).toEqual(['sounds/done.wav'])
  await w.clock.advance(5_000)
  await turn($, 't6', 130_000)
  expect(w.sounds.length).toBe(2)
})

test('a subagent turn is not a finished turn', async ($, on) => {
  const w = world(on, {})
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await start($)
  await turn($, 's1', 300_000, { agentId: 'a0' })
  expect(w.toasts).toEqual([])
})

for (const [option, toast, sound] of [['toast+sound', true, true], ['toast', true, false], ['sound', false, true], ['off', false, false]] as const) {
  test(`done_notice ${option}`, { options: { done_notice: option } }, async ($, on) => {
    const w = world(on, {})
    on('turn.complete', (_, e) => ({ text: e.answer }))
    await start($)
    await turn($, 't1', 130_000)
    expect(w.toasts).toEqual(toast ? ['Turn finished after 2m 10s.'] : [])
    expect(w.sounds).toEqual(sound ? ['sounds/done.wav'] : [])
  })
}

test('done_after_seconds moves the bar for a long turn', { options: { done_after_seconds: 200 } }, async ($, on) => {
  const w = world(on, {})
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await start($)
  await turn($, 't1', 130_000)
  expect(w.toasts).toEqual([])
  await turn($, 't2', 210_000)
  expect(w.toasts).toEqual(['Turn finished after 3m 30s.'])
})

const spawnArgs = {
  tool_use_id: 't', prompt: 'p', description: 'd', subagentType: 'Explore',
  provider: { plugin: 'engine', tier: 'core' as const }, model: 'sonnet', parentModel: 'opus', background: true, fork: false,
}

test('a long stretch of agent work ends with one notice; a short one with none', async ($, on) => {
  const w = world(on, {})
  on('agent.spawn', () => ({ model: 'm', agentId: 'a0' }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await start($)
  await $.agent.spawn(spawnArgs)
  w.agents = [{ status: 'running' }]
  await w.clock.advance(90_000)
  await turn($, 'x1', 1_000, { agentId: 'a0' })
  expect(w.toasts).toEqual([])
  w.agents = [{ status: 'idle' }]
  await turn($, 'x2', 1_000, { agentId: 'a0' })
  expect(w.toasts).toEqual(['All agents have finished.'])
  await w.clock.advance(10_000)
  await $.agent.spawn(spawnArgs)
  w.agents = [{ status: 'running' }]
  await w.clock.advance(5_000)
  w.agents = []
  await turn($, 'x3', 1_000, { agentId: 'a0' })
  expect(w.toasts).toHaveLength(1)
})

// ─── a tool call passes through ──────────────────────────────────────

test('a tool call passes through unchanged while a build is observed', async ($, on) => {
  const w = world(on, BUILD_FILES)
  on('tool.call', () => ({ result: { marker: 7 } as never }))
  await start($)
  const plain = await $.tool.call({ tool: 'Bash', command: 'ls -la', tool_use_id: 'tu0' } as never)
  expect(plain.result).toEqual({ marker: 7 } as never)
  const built = await $.tool.call({ tool: 'Bash', command: 'cd ios && bundle exec fastlane beta', tool_use_id: 'tu1' } as never)
  expect(built.result).toEqual({ marker: 7 } as never)
  void w
})

// ─── build card ──────────────────────────────────────────────────────

const toolRow = ($: Engine, id: string, command: string, extra: Record<string, unknown> = {}) => $.ui.mount({
  plugin: 'nextc-runs', component: 'ToolUse', requestId: id, surface: 'terminal',
  props: { tool_use_id: id, tool: 'Bash', input: { command, ...extra }, isRunning: false, isErrored: false, isInterrupted: false },
} as never)

test('a build command gets a card under its row; another command does not', async ($, on) => {
  const w = world(on, BUILD_FILES)
  on('tool.call', () => ({ result: {} }))
  await start($)
  const command = 'cd ios && bundle exec fastlane beta'
  await $.tool.call({ tool: 'Bash', command, tool_use_id: 'tu1' } as never)
  await w.clock.advance(1_000)
  const built = await toolRow($, 'tu1', command)
  const lines = (await built.findAll({ type: 'Text' })).map((x) => x.text)
  expect(lines.some((l) => l === '  ⎿ build 1.4.0+52 · command finished in 0s · the buildlog still says in progress')).toBe(true)
  await built.unmount()
  const plain = await toolRow($, 'tu2', 'ls -la')
  expect((await plain.findAll({ type: 'Text' })).some((x) => x.text.includes('⎿'))).toBe(false)
  await plain.unmount()
})

test('a build started in the background is not called finished when its command returns', async ($, on) => {
  const w = world(on, BUILD_FILES)
  on('tool.call', () => ({ result: {} }))
  await start($)
  const command = 'cd ios && bundle exec fastlane beta'
  await $.tool.call({ tool: 'Bash', command, run_in_background: true, tool_use_id: 'bg1' } as never)
  await w.clock.advance(60_000)
  const row = await toolRow($, 'bg1', command, { run_in_background: true })
  const lines = (await row.findAll({ type: 'Text' })).map((x) => x.text)
  expect(lines.some((l) => l.startsWith('  ⎿ build 1.4.0+52 · started in the background'))).toBe(true)
  expect(lines.some((l) => l.includes('finished'))).toBe(false)
  await row.unmount()
})

test('build_card off leaves the row alone and takes no start stamp', { options: { build_card: false } }, async ($, on) => {
  const w = world(on, BUILD_FILES)
  on('tool.call', () => ({ result: {} }))
  await start($)
  const command = 'cd ios && bundle exec fastlane beta'
  await $.tool.call({ tool: 'Bash', command, tool_use_id: 'tu1' } as never)
  const row = await toolRow($, 'tu1', command)
  expect((await row.findAll({ type: 'Text' })).some((x) => x.text.includes('⎿'))).toBe(false)
  await row.unmount()
  expect(w.reads).toEqual([])
})
