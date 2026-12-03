import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { MockClock } from 'claude-code/testing'
import type { On } from 'claude-code'

const HOME = '/home/tester'
const CWD = '/work/app'
const NOW = Date.parse('2026-11-16T10:00:00Z')

type World = {
  toasts: string[]
  opens: string[]
  closes: string[]
  lists: number
  agents: { status: string; id?: string; description?: string; type?: string; name?: string; teammateId?: string; parentId?: string }[]
  clock: MockClock
}

// The engine beneath the plugin: a roster the test sets, a terminal that draws, and a clock that
// moves only when told.
function world(on: On, opts: { surfaces?: string[]; isPlaced?: boolean } = {}): World {
  const w: World = { toasts: [], opens: [], closes: [], lists: 0, agents: [], clock: mock.clock(on, { now: NOW }) }
  mock.env(on, { HOME })
  on('session.surfaces', () => ({ value: (opts.surfaces ?? ['terminal']) as never }))
  on('session.cwd', () => ({ value: CWD }))
  on('agent.list', () => {
    w.lists += 1
    return { value: w.agents.map((a, i) => ({ id: `a${i}`, description: 'd', type: 'Explore', ...a })) as never }
  })
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', (_, e) => {
    w.opens.push(e.id)
    return { value: opts.isPlaced === false ? { isPlaced: false, reason: 'no room' } : { isPlaced: true } }
  })
  on('ui.close', (_, e) => {
    w.closes.push(e.id)
    return { value: undefined }
  })
  on('ui.toast', (_, e) => {
    w.toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.log', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  return w
}

const start = ($: Engine) => $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })

const cmd = (command: string, args: string) => ({
  command, args, origin: { kind: 'composer' as const }, presentation: { isFullscreen: true, columns: 80 },
})

const crewPane = ($: Engine, surface: 'terminal' | 'desktop' = 'terminal', bodyColumns = 120) => $.ui.mount({
  plugin: 'nextc-agents', component: 'Pane', requestId: 'crew', surface,
  props: { title: 'agents', isFocused: false, bodyColumns, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
})

const band = (columns: number, hasSurvey = false) => ({
  plugin: 'nextc-agents',
  component: 'AbovePrompt',
  props: { hasSurvey, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: columns - 5, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const)

async function bandText($: Engine, columns: number, surface: 'terminal' | 'desktop' = 'terminal', hasSurvey = false): Promise<string> {
  const ui = await $.ui.mount({ ...band(columns, hasSurvey), surface })
  const text = (await ui.findAll({ type: 'Text' })).map((t) => t.text).join('')
  await ui.unmount()
  return text
}

function crewHooks(on: On, results: Record<string, unknown> = {}) {
  on('tool.call', (_, e) => ({ result: (results[e.tool] ?? {}) as never }))
  on('agent.spawn', () => ({ model: 'resolved-model', agentId: 'a0' }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
}

const spawnArgs = (subagentType: string) => ({
  tool_use_id: 't', prompt: 'p', description: 'd', subagentType,
  provider: { plugin: 'nextc-agents', tier: 'core' as const }, model: 'sonnet', parentModel: 'opus', background: true, fork: false,
})

const texts = async (pane: Awaited<ReturnType<typeof crewPane>>) => (await pane.findAll({ type: 'Text' })).map((t) => t.text)

test('two agents open nothing; /nextc-crew opens the pane, which shows each agent and collapses on request', async ($, on) => {
  const w = world(on)
  crewHooks(on)
  await start($)
  w.agents = [{ status: 'running', type: 'code-reviewer', description: 'review the diff' }]
  await $.agent.spawn(spawnArgs('code-reviewer'))
  w.agents.push({ status: 'running', type: 'Explore', description: 'find call sites' })
  await $.agent.spawn(spawnArgs('Explore'))
  expect(w.opens).toEqual([])
  expect((await $.command.run(cmd('nextc-crew', ''))).text).toBe('Agents pane open. agents: 2 running')
  expect(w.opens).toEqual(['crew'])
  await w.clock.advance(65_000)
  await $.tool.call({ tool: 'Read', file_path: '/work/app/lib/sync.dart', agentId: 'a0' } as never)
  await $.tool.call({ tool: 'Bash', command: 'export TOKEN=abc123', agentId: 'a1' } as never)
  const pane = await crewPane($)
  const shown = await texts(pane)
  expect(shown[0]).toBe('agents: 2 running')
  expect(shown).toContain('code-reviewer  review the diff  running · 1m 05s · 1 tool  Read sync.dart')
  expect(shown.join('\n')).not.toContain('abc123')
  await pane.press({ key: 'collapse' })
  expect(await pane.find({ key: 'expand' })).toBeDefined()
  await pane.press({ key: 'expand' })
  expect(await pane.find({ key: 'collapse' })).toBeDefined()
  w.agents = w.agents.map((a) => ({ ...a, status: 'completed' }))
  await $.turn.complete({ answer: 'sub', durationMs: 1, isAborted: false, turnId: 's', agentId: 'a0', reason: 'answer' })
  expect(await pane.find({ key: 'collapse' })).toBeDefined()
  expect((await texts(pane))[0]).toBe('agents: 2 done')
  await pane.unmount()
  expect(w.opens).toEqual(['crew'])
  expect(w.toasts).toEqual([])
})

test('a background agent that finished and left the roster is not reported as "no agents yet"', async ($, on) => {
  const w = world(on)
  crewHooks(on)
  await start($)
  expect((await $.command.run(cmd('nextc-crew', 'off'))).text).toBe('Agents pane closed.')
  let pane = await crewPane($)
  expect(await texts(pane)).toEqual(['agents: none', 'No agents in this session yet.'])
  await pane.unmount()
  w.agents = [{ status: 'running', type: 'Explore', description: 'find hasReading' }]
  await $.agent.spawn(spawnArgs('Explore'))
  expect(await bandText($, 120)).toContain('agents: 1 running')
  w.agents = []
  await $.turn.complete({ answer: 'sub', durationMs: 1, isAborted: false, turnId: 's', agentId: 'a0', reason: 'answer' })
  expect(await bandText($, 120)).toBe('')
  expect((await $.command.run(cmd('nextc-crew', ''))).text).toBe('Agents pane open. agents: none')
  pane = await crewPane($)
  expect(await texts(pane)).toEqual(['agents: none', 'None running now. 1 agent ran earlier in this session.'])
  await pane.unmount()
})

test('the pane draws on the terminal and the desktop', async ($, on) => {
  const w = world(on)
  crewHooks(on)
  await start($)
  w.agents = [{ status: 'running', type: 'Explore', description: 'find call sites' }]
  await $.agent.spawn(spawnArgs('Explore'))
  for (const surface of ['terminal', 'desktop'] as const) {
    const pane = await crewPane($, surface)
    expect((await texts(pane))[0]).toBe('agents: 1 running')
    await pane.unmount()
  }
})

test('a team shows the shared task list and each teammate on its task', async ($, on) => {
  const w = world(on)
  crewHooks(on, {
    TaskCreate: { task: { id: '1', subject: 'Build login' } },
    TaskUpdate: { success: true, taskId: '1', updatedFields: ['status', 'owner'] },
  })
  await start($)
  w.agents = [{ status: 'running', type: 'teammate', description: 'implement', teammateId: 'dev@sprint' }]
  await $.agent.spawn(spawnArgs('teammate'))
  expect(w.opens).toEqual([])
  await $.tool.call({ tool: 'TaskCreate', subject: 'Build login', description: 'x' } as never)
  await $.tool.call({ tool: 'TaskUpdate', taskId: '1', status: 'in_progress', owner: 'dev', agentId: 'a0' } as never)
  const pane = await crewPane($)
  const shown = await texts(pane)
  expect(shown[1]).toBe('team sprint · tasks 0/1 done, 1 in progress')
  expect(shown[2]).toContain('dev  Build login  running')
  await pane.unmount()
})

test('/nextc-crew answers in text where nothing can draw, and off closes the pane', async ($, on) => {
  const w = world(on, { surfaces: [] })
  crewHooks(on)
  await $.session.start({ cwd: CWD, surface: null, isInteractive: false })
  w.agents = [{ status: 'running', type: 'Explore', description: 'find call sites' }]
  expect((await $.command.run(cmd('nextc-crew', ''))).text).toBe('agents: 1 running\nExplore  find call sites  running')
  expect((await $.command.run(cmd('nextc-crew', 'off'))).text).toBe('Agents pane closed.')
  expect(w.closes).toEqual(['crew'])
  expect((await $.command.run(cmd('nextc-crew', 'nonsense'))).text).toBe('Usage: /nextc-crew [off]')
})

test('no room for a pane gives the agents as text', async ($, on) => {
  const w = world(on, { isPlaced: false })
  crewHooks(on)
  await start($)
  w.agents = [{ status: 'running', type: 'Explore', description: 'find call sites' }]
  const text = (await $.command.run(cmd('nextc-crew', ''))).text ?? ''
  expect(text).toContain('No room for a pane')
  expect(text).toContain('Explore  find call sites  running')
  expect(w.closes).toEqual(['crew'])
})

test('a tool call passes through unchanged while it is observed', async ($, on) => {
  world(on)
  crewHooks(on, { Read: { marker: 7 }, TaskList: { tasks: [] } })
  await start($)
  const ran = await $.tool.call({ tool: 'Read', file_path: '/x', agentId: 'zz' } as never)
  expect(ran.result).toEqual({ marker: 7 } as never)
  const listed = await $.tool.call({ tool: 'TaskList' } as never)
  expect(listed.result).toEqual({ tasks: [] } as never)
})

test('an idle team never opens or collapses the pane by itself', async ($, on) => {
  const w = world(on)
  crewHooks(on)
  await start($)
  w.agents = [{ status: 'idle', type: 'teammate', description: 'verify', teammateId: 'qa@sprint' }]
  await $.agent.spawn(spawnArgs('teammate'))
  await $.command.run(cmd('nextc-crew', ''))
  const pane = await crewPane($)
  await pane.press({ key: 'collapse' })
  for (const turnId of ['t1', 't2', 't3']) {
    await $.turn.complete({ answer: 'x', durationMs: 1, isAborted: false, turnId, reason: 'answer' })
    expect(await pane.find({ key: 'expand' })).toBeDefined()
  }
  await pane.unmount()
  expect(w.opens).toEqual(['crew'])
})

test('an agent the engine drops from its list is not counted as still working', async ($, on) => {
  const w = world(on)
  crewHooks(on)
  await start($)
  w.agents = [{ status: 'running' }, { status: 'running' }]
  await $.agent.spawn(spawnArgs('Explore'))
  await $.tool.call({ tool: 'Read', file_path: '/x/a.ts', agentId: 'a0' } as never)
  await $.tool.call({ tool: 'Read', file_path: '/x/b.ts', agentId: 'a1' } as never)
  w.agents = []
  await $.turn.complete({ answer: 'sub', durationMs: 1, isAborted: false, turnId: 's', agentId: 'a0', reason: 'answer' })
  const pane = await crewPane($)
  expect((await texts(pane))[0]).toBe('agents: none')
  await pane.unmount()
  expect(await bandText($, 100)).toBe('')
})

test('the row shows while agents exist and goes when they are done', async ($, on) => {
  const w = world(on)
  crewHooks(on, { TaskList: { tasks: [{ id: '1', subject: 'Ship', status: 'completed', owner: 'qa' }] } })
  await start($)
  expect(await bandText($, 100)).toBe('')
  w.agents = [{ status: 'running' }, { status: 'idle', teammateId: 'qa@sprint' }]
  await $.agent.spawn(spawnArgs('Explore'))
  await $.tool.call({ tool: 'TaskList' } as never)
  const text = await bandText($, 100)
  expect(text).toBe('agents: 1 running, 1 idle · tasks 1/1 done · /nextc-crew')
  expect(await bandText($, 100, 'desktop')).toBe(text)
  expect(await bandText($, 30)).toBe('agents: 1 running, 1 idle')
  expect(await bandText($, 100, 'terminal', true)).toBe('')
  w.agents = w.agents.map((a) => ({ ...a, status: 'completed' }))
  await $.turn.complete({ answer: 'x', durationMs: 1, isAborted: false, turnId: 'z', reason: 'answer' })
  expect(await bandText($, 100)).toBe('')
})

test('the row gives way while the pane is open', async ($, on) => {
  const w = world(on)
  crewHooks(on)
  await start($)
  w.agents = [{ status: 'running' }]
  await $.agent.spawn(spawnArgs('Explore'))
  expect(await bandText($, 100)).toContain('agents: 1 running')
  await $.command.run(cmd('nextc-crew', ''))
  expect(await bandText($, 100)).toBe('')
  await $.command.run(cmd('nextc-crew', 'off'))
  expect(await bandText($, 100)).toContain('agents: 1 running')
})

test('the refresh timer runs only while the pane is open and an agent works', async ($, on) => {
  const w = world(on)
  crewHooks(on)
  await start($)
  w.agents = [{ status: 'running' }]
  await $.agent.spawn(spawnArgs('Explore'))
  const closed = w.lists
  await w.clock.advance(20_000)
  expect(w.lists).toBe(closed)
  await $.command.run(cmd('nextc-crew', ''))
  const opened = w.lists
  await w.clock.advance(10_000)
  expect(w.lists).toBe(opened + 2)
  w.agents = w.agents.map((a) => ({ ...a, status: 'completed' }))
  await w.clock.advance(5_000)
  const done = w.lists
  await w.clock.advance(20_000)
  expect(w.lists).toBe(done)
  w.agents = [{ status: 'running' }]
  await $.command.run(cmd('nextc-crew', ''))
  const again = w.lists
  await $.command.run(cmd('nextc-crew', 'off'))
  await w.clock.advance(20_000)
  expect(w.lists).toBe(again)
})

test('with no surface, nothing is read and no timer starts', async ($, on) => {
  const w = world(on, { surfaces: [] })
  crewHooks(on)
  await $.session.start({ cwd: CWD, surface: null, isInteractive: false })
  w.agents = [{ status: 'running' }, { status: 'running' }]
  await $.agent.spawn(spawnArgs('Explore'))
  await $.tool.call({ tool: 'Read', file_path: '/x/a.ts', agentId: 'a0' } as never)
  await $.turn.complete({ answer: 'x', durationMs: 1, isAborted: false, turnId: 't', agentId: 'a0', reason: 'answer' })
  await w.clock.advance(20_000)
  expect(w.lists).toBe(0)
  expect(w.opens).toEqual([])
  expect(w.toasts).toEqual([])
})

test('/clear empties the roster and closes the pane', async ($, on) => {
  const w = world(on)
  crewHooks(on)
  await start($)
  w.agents = [{ status: 'running' }]
  await $.agent.spawn(spawnArgs('Explore'))
  await $.command.run(cmd('nextc-crew', ''))
  w.agents = []
  await $.session.end({ reason: 'clear', sessionId: 'sess-1', resume: { id: 'sess-1' } as never })
  expect(w.closes).toEqual(['crew'])
  expect(await bandText($, 100)).toBe('')
  const pane = await crewPane($)
  expect((await texts(pane))[0]).toBe('agents: none')
  await pane.unmount()
})
