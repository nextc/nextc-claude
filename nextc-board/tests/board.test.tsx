import { expect, test } from 'claude-code/testing'
import type { Engine, MockClock } from 'claude-code/testing'
import { mock } from 'claude-code/testing'
import type { On } from 'claude-code'

const CWD = '/work/app'
const NOW = Date.parse('2026-11-16T10:00:00Z')

type Files = Record<string, { text: string; mtimeMs: number }>
type World = { files: Map<string, { text: string; mtimeMs: number }>; reads: string[]; writes: string[]; fills: string[]; submits: string[]; toasts: string[]; opens: string[]; closes: string[]; draft: string; clock: MockClock }

// The engine beneath the plugin: files in memory with their own times, a prompt box that records
// what is put in it, and a clock that moves only when told.
function world(on: On, files: Files = {}, opts: { surfaces?: string[]; isPlaced?: boolean } = {}): World {
  const w: World = { files: new Map(Object.entries(files)), reads: [], writes: [], fills: [], submits: [], toasts: [], opens: [], closes: [], draft: '', clock: undefined as never }
  const childrenOf = (dir: string) => {
    const names = new Set<string>()
    for (const p of w.files.keys()) if (p.startsWith(`${dir}/`)) names.add(p.slice(dir.length + 1).split('/')[0]!)
    return names
  }
  w.clock = mock.clock(on, { now: NOW })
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
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('prompt.read', () => ({ value: { text: w.draft, cursor: w.draft.length } }))
  on('prompt.fill', (_, e) => {
    w.fills.push(e.text)
    return { isFilled: true }
  })
  on('prompt.submit', (_, e) => {
    w.submits.push(e.text)
    return { text: e.text }
  })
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
  on('prompt.autocomplete', () => ({ suggestions: [{ text: '#engine', label: 'engine row' }] }) as never)
  return w
}

const start = ($: Engine) => $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })

const cmd = (command: string, args: string) => ({
  command, args, origin: { kind: 'composer' as const }, presentation: { isFullscreen: true, columns: 80 },
})

const TASKS_MD = '# Tasks\n\n## M1 Setup\n- [x] Create project\n- [x] Add packages\n\n## M2 Auth\n- [x] Login screen\n- [~] Wire auth service\n- [ ] Password reset\n- [!] Apple sign-in\n'
const LEDGER_MD = '# Critical reviews\n\n## 2026-11-10 — SAFE TO SHIP — token refresh\n- Files: lib/auth/refresh.dart\n\n## 2026-11-16 — FIX FIRST — purchase grant\n- Files: lib/iap/orders.dart\n'
const BUILD_MD = '# Build Log\n\n## Build #52 — 1.4.0+52 (2026-11-16 09:40)\n- **Status:** in progress\n'

const PROJECT_FILES: Files = {
  [`${CWD}/docs/tasks.md`]: { text: TASKS_MD, mtimeMs: NOW - 3_600_000 },
  [`${CWD}/docs/buildlog.md`]: { text: BUILD_MD, mtimeMs: NOW },
  [`${CWD}/docs/qc/critical-reviews.md`]: { text: LEDGER_MD, mtimeMs: NOW },
  [`${CWD}/pubspec.yaml`]: { text: 'name: app\nversion: 1.4.0+52\n', mtimeMs: NOW },
  [`${CWD}/.git/HEAD`]: { text: 'ref: refs/heads/feature/login\n', mtimeMs: NOW },
  [`${CWD}/CHANGELOG.md`]: { text: '# Changelog\n\n## 2026-11-15\n', mtimeMs: NOW },
  [`${CWD}/docs/proposal.md`]: { text: 'x', mtimeMs: NOW },
}

const boardPane = ($: Engine, surface: 'terminal' | 'desktop' = 'terminal', bodyColumns = 120) => $.ui.mount({
  plugin: 'nextc-board', component: 'Pane', requestId: 'board', surface,
  props: { title: 'app', isFocused: false, bodyColumns, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
})

test('/nextc-board draws the project from its own files, with three tabs, and collapses to one line', async ($, on) => {
  const w = world(on, PROJECT_FILES)
  await start($)
  expect((await $.command.run(cmd('nextc-board', ''))).text).toBe('Board pane open. app · tasks 3/6 · build 1.4.0+52 …')
  expect(w.opens).toEqual(['board'])
  for (const surface of ['terminal', 'desktop'] as const) {
    const pane = await boardPane($, surface)
    let shown = (await pane.findAll({ type: 'Text' })).map((x) => x.text)
    expect(shown[0]).toBe('app  1.4.0+52 · feature/login')
    expect(shown[1]).toBe('● explore ─ ○ kickoff ─ ◉ tasks ─ ◉ build ─ ○ aso')
    expect(shown.some((l) => /^█+░+ 3\/6 {2}50%$/.test(l))).toBe(true)
    expect(shown.some((l) => l.startsWith('M2 Auth') && l.endsWith('1/4'))).toBe(true)
    expect(shown).toContain('▸ doing    Wire auth service')
    expect(shown).toContain('! blocked  Apple sign-in')
    expect(shown.some((l) => l.startsWith('last review  2026-11-16  FIX FIRST'))).toBe(true)
    expect(await pane.find({ key: 'tab-activity' })).toBeUndefined()
    await pane.press({ key: 'tab-quality' })
    shown = (await pane.findAll({ type: 'Text' })).map((x) => x.text)
    expect(shown).toContain('2026-11-10  SAFE TO SHIP  token refresh')
    expect(shown).toContain('changelog  last entry 2026-11-15')
    expect(shown).toContain('tasks      updated 1h ago')
    await pane.press({ key: 'tab-overview' })
    await pane.press({ key: 'collapse' })
    expect((await pane.findAll({ type: 'Text' }))[0]!.text).toContain('app · tasks 3/6')
    expect(await pane.find({ key: 'expand' })).toBeDefined()
    await pane.press({ key: 'expand' })
    await pane.unmount()
  }
  expect(w.writes).toEqual([])
  expect(w.submits).toEqual([])
  expect((await $.command.run(cmd('nextc-board', 'nonsense'))).text).toBe('Usage: /nextc-board [overview | tasks | quality | off]')
})

test('[next task] fills the fixed request and never a task\'s text; a draft is left alone', async ($, on) => {
  const w = world(on, PROJECT_FILES)
  await start($)
  await $.command.run(cmd('nextc-board', 'tasks'))
  const pane = await boardPane($)
  await pane.press({ key: 'next-task' })
  expect(w.fills).toEqual(['Work on the next open task in docs/tasks.md: the first one in progress, else the first todo.'])
  w.draft = 'my own draft'
  await pane.press({ key: 'next-task' })
  expect(w.fills.length).toBe(1)
  expect(w.toasts.length).toBe(1)
  await pane.unmount()
})

test('the board answers in text where nothing can draw or no pane fits, and an empty project says what is missing', async ($, on) => {
  world(on, {}, { surfaces: [] })
  await start($)
  const text = (await $.command.run(cmd('nextc-board', ''))).text ?? ''
  expect(text).toContain('No docs/tasks.md with checkbox tasks in this project.')
  expect(text).toContain('no review recorded in docs/qc/critical-reviews.md')
})

test('with no room for a pane the board comes back as text', async ($, on) => {
  const w = world(on, PROJECT_FILES, { isPlaced: false })
  await start($)
  const text = (await $.command.run(cmd('nextc-board', ''))).text ?? ''
  expect(text.startsWith('No room for a pane in this window, so here is the board as text.')).toBe(true)
  expect(w.closes).toContain('board')
})

test('the pane re-scans on its own timer and re-reads only the files that changed; off closes it and stops the timer', async ($, on) => {
  const w = world(on, PROJECT_FILES)
  await start($)
  await $.command.run(cmd('nextc-board', ''))
  const readsOf = (name: string) => w.reads.filter((p) => p.endsWith(name)).length
  expect(readsOf('docs/tasks.md')).toBe(1)
  await w.clock.advance(60_000)
  expect(readsOf('docs/tasks.md')).toBe(1)
  w.files.set(`${CWD}/docs/tasks.md`, { text: `${TASKS_MD}- [ ] One more\n`, mtimeMs: NOW + 1000 })
  await w.clock.advance(60_000)
  expect(readsOf('docs/tasks.md')).toBe(2)
  expect(readsOf('docs/buildlog.md')).toBe(1)
  expect((await $.command.run(cmd('nextc-board', 'off'))).text).toBe('Board pane closed.')
  expect(w.closes).toContain('board')
  w.files.set(`${CWD}/docs/tasks.md`, { text: TASKS_MD, mtimeMs: NOW + 2000 })
  await w.clock.advance(120_000)
  expect(readsOf('docs/tasks.md')).toBe(2)
})

test('/clear closes the pane and starts the facts over', async ($, on) => {
  const w = world(on, PROJECT_FILES)
  await start($)
  await $.command.run(cmd('nextc-board', ''))
  await $.session.end({ reason: 'clear', sessionId: 'sess-1', resume: { id: 'sess-1' } as never })
  expect(w.closes).toContain('board')
  const reads = w.reads.length
  await w.clock.advance(180_000)
  expect(w.reads.length).toBe(reads)
})

// The test engine dispatches the event; its typings do not list it on $.prompt yet.
const autocomplete = ($: Engine, input: unknown) =>
  ($.prompt as unknown as { autocomplete: (i: unknown) => Promise<{ suggestions: { text: string }[] }> }).autocomplete(input)

test('# lists at most eight open tasks after the engine\'s rows, and writes nothing', async ($, on) => {
  const many = Array.from({ length: 12 }, (_, i) => `- [ ] task ${i}`).join('\n')
  const w = world(on, { [`${CWD}/docs/tasks.md`]: { text: `# Tasks\n${many}\n`, mtimeMs: NOW } })
  await start($)
  const r = await autocomplete($, { token: '#', text: '#', cursor: 1 })
  expect(r.suggestions.length).toBe(9)
  expect(r.suggestions[0]!.text).toBe('#engine')
  expect(w.writes).toEqual([])
})

test('task_typeahead off adds no task to the list', { options: { task_typeahead: false } }, async ($, on) => {
  world(on, { [`${CWD}/docs/tasks.md`]: { text: '# Tasks\n- [ ] one\n', mtimeMs: NOW } })
  await start($)
  const r = await autocomplete($, { token: '#', text: '#', cursor: 1 })
  expect(r.suggestions.map((s) => s.text)).toEqual(['#engine'])
})
