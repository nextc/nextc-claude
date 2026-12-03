import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

const CWD = '/work/app'
const NOW = Date.parse('2026-11-16T10:00:00Z')

type World = { toasts: string[]; fills: string[]; submits: string[]; logs: string[]; commands: string[]; draft: string }

// The engine beneath the plugin: a prompt box that records what is put in it, a command list,
// and nothing else the mod touches. `config` is a built-in; the rest are plugin commands.
function world(on: On, opts: { surfaces?: string[] } = {}): World {
  const w: World = { toasts: [], fills: [], submits: [], logs: [], commands: ['config', 'review'], draft: '' }
  mock.clock(on, { now: NOW })
  on('session.surfaces', () => ({ value: (opts.surfaces ?? ['terminal']) as never }))
  on('session.cwd', () => ({ value: CWD }))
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
  on('ui.log', (_, e) => {
    w.logs.push(e.text)
    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  return w
}

function turnHooks(on: On, results: Record<string, unknown> = {}) {
  on('tool.call', (_, e) => ({ result: (results[e.tool] ?? {}) as never }))
  on('agent.spawn', () => ({ model: 'resolved-model' }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('command.run', () => ({}))
}

// What the engine stamps on a typed command: the person's Enter, a fullscreen terminal.
const cmd = (command: string, args: string) => ({
  command, args, origin: { kind: 'composer' as const }, presentation: { isFullscreen: true, columns: 160 },
})

const start = ($: Engine) => $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })

const typed = ($: Engine, text = 'do the work') => $.prompt.submit({ text, origin: { kind: 'composer' } } as never)

// A typed slash command reaches prompt.submit with the command the engine resolved.
const typedCommand = ($: Engine, name: string, args = '') =>
  $.prompt.submit({ text: `/${name} ${args}`.trim(), origin: { kind: 'composer' }, command: { name, args } } as never)

// The note a prompt leaves is written without holding the prompt up; this lets its awaits finish.
const settle = async () => {
  for (let i = 0; i < 2000; i++) await Promise.resolve()
}

const answer = ($: Engine, turnId: string, extra: Record<string, unknown> = {}) =>
  $.turn.complete({ answer: 'done', durationMs: 1, isAborted: false, turnId, reason: 'answer', ...extra } as never)

const spawn = (subagentType: string, model: string | undefined, background = false) =>
  ({ tool_use_id: 't', prompt: 'secret prompt', description: 'd', subagentType, model, parentModel: 'opus', background, fork: false }) as never

const edit = ($: Engine, file: string) => $.tool.call({ tool: 'Edit', file_path: `${CWD}/${file}`, old_string: 'a', new_string: 'b' } as never)
const bash = ($: Engine, command: string, extra: Record<string, unknown> = {}) => $.tool.call({ tool: 'Bash', command, ...extra } as never)

test('the turn line names skills and agents, and only on the main loop', async ($, on) => {
  world(on)
  turnHooks(on)
  await start($)
  await $.tool.call({ tool: 'Skill', skill: 'flutter-l10n-translate', args: 'secret args' })
  await $.agent.spawn(spawn('flutter-l10n-agent', 'sonnet'))
  await $.agent.spawn(spawn('code-reviewer', 'sonnet'))
  await $.agent.spawn(spawn('code-reviewer', 'sonnet'))
  const sub = await $.turn.complete({ answer: 'sub', durationMs: 1, isAborted: false, turnId: 's', agentId: 'a1', reason: 'answer' })
  expect(sub.text).toBe('sub')
  const main = await answer($, 'm')
  expect(main.text).toBe('used · skills: flutter-l10n-translate · agents: flutter-l10n-agent (sonnet), code-reviewer ×2 (sonnet)')
  expect(main.text).not.toContain('secret')
  expect((await answer($, 'm2')).text).toBe('done')
})

test('a slash-typed skill counts; a built-in command and /nextc-lesson do not', async ($, on) => {
  world(on)
  turnHooks(on)
  await start($)
  await typedCommand($, 'review', 'x')
  await typedCommand($, 'config')
  await typedCommand($, 'nextc-lesson')
  await settle()
  expect((await answer($, 'm')).text).toBe('used · skills: /review')
})

test('the turn line can be turned off', { options: { used_line: false } }, async ($, on) => {
  world(on)
  turnHooks(on)
  await start($)
  await $.tool.call({ tool: 'Skill', skill: 'flutter-build' })
  await typedCommand($, 'review', 'x')
  await settle()
  expect((await answer($, 'm')).text).toBe('done')
})

test('code changed with no check is "not checked": the line says so, and nothing is filled or sent', async ($, on) => {
  const w = world(on)
  turnHooks(on)
  await start($)
  await typed($)
  await edit($, 'lib/widgets/card.dart')
  await edit($, 'README.md')
  const done = await answer($, 't1')
  expect(done.text).toBe('not checked · 1 code file changed, no check ran after the last edit')
  await settle()
  expect(w.submits.length).toBe(1)
  expect(w.fills).toEqual([])
  expect(w.toasts).toEqual([])
})

test('a passing check after the last edit is proof; an edit after it makes the proof stale; a failing check shows', async ($, on) => {
  world(on)
  let isFailing = false
  on('tool.call', () => (isFailing ? ({ result: {}, text: 'exit 1', isError: true } as never) : { result: {} as never }))
  on('agent.spawn', () => ({ model: 'm', agentId: 'a0' }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await start($)
  await typed($)
  await edit($, 'lib/a.dart')
  await bash($, 'cd app && fvm flutter analyze --no-pub lib/ --token=SECRET')
  await bash($, 'ls -la')
  const ok = await answer($, 't1')
  expect(ok.text).toBe('checked · flutter analyze ✓')
  expect(ok.text).not.toContain('SECRET')
  // Next turn: a check, then an edit after it.
  await bash($, 'flutter test test/a_test.dart')
  await edit($, 'lib/a.dart')
  expect((await answer($, 't2')).text).toBe('not checked · 1 code file changed, no check ran after the last edit')
  isFailing = true
  await bash($, 'npm run typecheck')
  expect((await answer($, 't3')).text).toBe('check failed · npm typecheck ✗')
  // A piped check hides its result: it does not count as passing, and the line says why.
  isFailing = false
  await edit($, 'lib/a.dart')
  await bash($, 'flutter test 2>&1 | tail -20')
  await bash($, 'dart analyze', { run_in_background: true })
  expect((await answer($, 't3b')).text).toBe('not checked · 1 code file changed, flutter test, dart analyze ran piped, chained or in the background, so the result was not seen')
  // A shell command that rewrites files makes an earlier check stale too.
  await bash($, 'flutter analyze')
  await bash($, "sed -i '' -e 's/a/b/' lib/a.dart")
  expect((await answer($, 't3c')).text).toBe('not checked · 2 code files changed, no check ran after the last edit')
  await bash($, 'flutter analyze && flutter test')
  expect((await answer($, 't3d')).text).toBe('checked · flutter analyze ✓ · flutter test ✓')
  // A turn that touched nothing gets no proof line.
  expect((await answer($, 't4')).text).toBe('done')
})

test('proof_line off stops the line and the tracking', { options: { proof_line: false } }, async ($, on) => {
  world(on)
  turnHooks(on)
  await start($)
  await edit($, 'lib/a.dart')
  expect((await answer($, 't1')).text).toBe('done')
})

test('verify_commands counts a project check besides the built-in ones', { options: { verify_commands: 'validate\\.js' } }, async ($, on) => {
  world(on)
  turnHooks(on)
  await start($)
  await edit($, 'lib/a.dart')
  await bash($, 'node scripts/validate.js')
  expect((await answer($, 't1')).text).toBe('checked · project check ✓')
})

test('another plugin\'s text under the answer is kept, and the lines follow it', async ($, on) => {
  world(on)
  on('tool.call', () => ({ result: {} }))
  on('turn.complete', () => ({ text: 'other plugin note' }))
  await start($)
  await edit($, 'lib/a.dart')
  expect((await answer($, 't1')).text).toBe('other plugin note\nnot checked · 1 code file changed, no check ran after the last edit')
})

test('a tool call passes through unchanged while it is observed', async ($, on) => {
  world(on)
  turnHooks(on, { Read: { marker: 7 }, Bash: { marker: 8 }, Edit: { marker: 9 } })
  await start($)
  expect((await $.tool.call({ tool: 'Read', file_path: '/x', agentId: 'zz' } as never)).result).toEqual({ marker: 7 } as never)
  expect((await bash($, 'flutter test')).result).toEqual({ marker: 8 } as never)
  expect((await edit($, 'lib/a.dart')).result).toEqual({ marker: 9 } as never)
})

test('a prompt that reads like a correction adds one line under the answer; /nextc-lesson fills a learn-eval request', async ($, on) => {
  const w = world(on)
  turnHooks(on)
  w.commands = ['config', 'learn-eval']
  await start($)
  await typed($, 'add a login screen')
  await settle()
  expect((await answer($, 't1')).text).toBe('done')
  await typed($, 'no, you should bump the minor version, not the patch')
  await settle()
  const done = await answer($, 't2')
  expect(done.text).toBe('lesson · that read like a correction: /nextc-lesson puts a request to record it in the prompt box')
  // The line is shown once, not on every turn the offer lasts.
  expect((await answer($, 't3')).text).toBe('done')
  const ran = await $.command.run(cmd('nextc-lesson', ''))
  expect(w.fills).toEqual(['/learn-eval I corrected you: "no, you should bump the minor version, not the patch". Record the lesson where it will load next time.'])
  expect(ran.text).toContain('The lesson request is in the prompt box')
  expect(w.submits.filter((s) => s.includes('learn-eval'))).toEqual([])
  expect((await $.command.run(cmd('nextc-lesson', ''))).text).toContain('No correction is waiting')
})

test('the lesson offer goes away after three turns, and /nextc-lesson off dismisses it', async ($, on) => {
  const w = world(on)
  turnHooks(on)
  await start($)
  await typed($, 'no, use the minor version')
  await settle()
  for (const id of ['a', 'b', 'c']) await answer($, id)
  expect((await $.command.run(cmd('nextc-lesson', ''))).text).toContain('No correction is waiting')
  await typed($, "don't commit yet")
  await settle()
  expect((await $.command.run(cmd('nextc-lesson', 'off'))).text).toBe('The lesson offer is dismissed.')
  expect((await $.command.run(cmd('nextc-lesson', ''))).text).toContain('No correction is waiting')
  expect(w.fills).toEqual([])
})

test('a credential-like correction is not kept, and a typed lesson command is not counted as a skill', async ($, on) => {
  const w = world(on)
  turnHooks(on)
  await start($)
  await typed($, 'no, the api key is sk-abc123')
  await settle()
  expect((await answer($, 't1')).text).toBe('done')
  await $.command.run(cmd('nextc-lesson', ''))
  expect((await answer($, 't2')).text).toBe('done')
  expect(w.fills).toEqual([])
})

test('lesson_offer off keeps no correction', { options: { lesson_offer: false } }, async ($, on) => {
  world(on)
  turnHooks(on)
  await start($)
  await typed($, 'no, use the minor version')
  await settle()
  expect((await answer($, 't1')).text).toBe('done')
  expect((await $.command.run(cmd('nextc-lesson', ''))).text).toContain('No correction is waiting')
})

test('/clear resets what the mod tracked', async ($, on) => {
  world(on)
  turnHooks(on)
  await start($)
  await typed($, 'no, use the minor version')
  await settle()
  await edit($, 'lib/a.dart')
  await $.tool.call({ tool: 'Skill', skill: 'flutter-build' })
  await $.session.end({ reason: 'clear', sessionId: 'sess-1' } as never)
  expect((await answer($, 't1')).text).toBe('done')
  expect((await $.command.run(cmd('nextc-lesson', ''))).text).toContain('No correction is waiting')
})

test('where nothing draws, the lines under the answer are still computed', async ($, on) => {
  world(on, { surfaces: [] })
  turnHooks(on)
  await $.session.start({ cwd: CWD, isInteractive: false } as never)
  await $.tool.call({ tool: 'Skill', skill: 'flutter-build' })
  expect((await answer($, 't1')).text).toBe('used · skills: flutter-build')
})
