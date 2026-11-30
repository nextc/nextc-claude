// nextc-board: where the project stands, read from the project's own files. A pane on request
// (/nextc-board) with overview, tasks and quality tabs, and a # typeahead of the open tasks in
// docs/tasks.md. It reads files only: it draws no row, sends nothing, writes nothing, and calls no model.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { ProjectFacts } from '../types'
import { canDraw, logDebug, truncate, clean } from './kit/base'
import { gitRootOf } from './kit/gitroot'
import { fillPrompt, pressAction } from './kit/prompt'
import {
  TABS,
  TWO_COLUMNS_FROM,
  boardBlocks,
  boardReport,
  branchOf,
  emptyFacts,
  firstChangelogDate,
  headerLines,
  nextTask,
  parseBuildHistory,
  parseLedger,
  summaryLine,
  versionOf,
  type Block,
  type Line,
  type Tab,
} from './lib/board'
import { parseTaskBoard, parseTasks, taskSuggestions, type TaskLine } from './lib/tasks'

type $ = EngineInterface

function debug($: $, where: string, err: unknown) {
  logDebug($, 'nextc-board', where, err)
}

const PANE = 'board'
// MAGIC: the pane re-scans this often while it is open; files that did not change are not read again.
const RESCAN_MS = 60_000
// MAGIC: a tasks file or any file the board reads past 2 MB is not one of these.
const FILE_MAX = 2_000_000
const NEXT_TASK_REQUEST = 'Work on the next open task in docs/tasks.md: the first one in progress, else the first todo.'

// Change a tag when the value's fields change: it declines what an earlier version stored.
const facts = atom({ plugin: 'nextc-board', key: 'facts' } as const, emptyFacts(), { shape: 'facts-1' })
const ui = atom({ plugin: 'nextc-board', key: 'ui' } as const, { isOpen: false, isCollapsed: false, tab: 'overview' }, { shape: 'ui-1' })

type UiState = { isOpen: boolean; isCollapsed: boolean; tab: Tab }
const patchUi = ($: $, patch: Partial<UiState>) => update($, ui, (u) => ({ ...(u ?? { isOpen: false, isCollapsed: false, tab: 'overview' as Tab }), ...patch }))

let isTaskTypeaheadOn = true
let rescanTimer: Timer | null = null
const fileCache = new Map<string, { mtimeMs: number; size: number; text: string }>()
let tasksCache: { path: string; mtimeMs: number; tasks: TaskLine[] } | null = null

async function readText($: $, path: string): Promise<{ text: string; mtimeMs: number } | null> {
  try {
    if (!(await $.fs.exists(path))) {
      fileCache.delete(path)
      return null
    }
    const st = await $.fs.stat(path)
    if (st.kind !== 'file' || st.size > FILE_MAX) return null
    // An unchanged file is not read again: the pane re-scans every 60 seconds while open.
    const hit = fileCache.get(path)
    if (hit !== undefined && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return { text: hit.text, mtimeMs: st.mtimeMs }
    const text = await $.fs.read(path)
    fileCache.set(path, { mtimeMs: st.mtimeMs, size: st.size, text })
    return { text, mtimeMs: st.mtimeMs }
  } catch (err) {
    debug($, `read ${path}`, err)
    return null
  }
}
const readFile = async ($: $, path: string) => (await readText($, path))?.text ?? null
const exists = async ($: $, path: string) => (await $.fs.exists(path)) === true

// EXTERNAL: open tasks from the project's docs/tasks.md, re-read only when the file changes.
async function openTasks($: $): Promise<TaskLine[]> {
  const cwd = await $.session.cwd()
  if (cwd === null || cwd === '') return []
  const path = `${cwd}/docs/tasks.md`
  if (!(await $.fs.exists(path))) return []
  const stat = await $.fs.stat(path)
  if (stat.kind !== 'file' || stat.size > FILE_MAX) return []
  if (tasksCache !== null && tasksCache.path === path && tasksCache.mtimeMs === stat.mtimeMs) return tasksCache.tasks
  const tasks = parseTasks(await $.fs.read(path))
  tasksCache = { path, mtimeMs: stat.mtimeMs, tasks }
  return tasks
}

// Reads what the pane shows from the project's own files. Every path is the git root (or the
// session folder) joined to a fixed name; a missing file is simply an empty block.
async function scanFacts($: $): Promise<ProjectFacts> {
  const cwd = await $.session.cwd()
  if (cwd === null || cwd === '') return emptyFacts()
  const root = (await gitRootOf($, cwd)) ?? cwd
  const now = await $.clock.now()
  const tasksFile = await readText($, `${root}/docs/tasks.md`)
  const buildlog = await readFile($, `${root}/docs/buildlog.md`)
  const ledger = await readFile($, `${root}/docs/qc/critical-reviews.md`)
  const head = await readFile($, `${root}/.git/HEAD`)
  const next: ProjectFacts = {
    name: clean(root.split(/[\\/]/).filter((x) => x !== '').pop() ?? '', 40) ?? '',
    version: versionOf({
      pubspec: await readFile($, `${root}/pubspec.yaml`),
      packageJson: await readFile($, `${root}/package.json`),
      unitySettings: await readFile($, `${root}/ProjectSettings/ProjectSettings.asset`),
    }),
    branch: branchOf(head),
    tasks: tasksFile === null ? null : parseTaskBoard(tasksFile.text),
    tasksMtimeMs: tasksFile?.mtimeMs ?? null,
    builds: buildlog === null ? [] : parseBuildHistory(buildlog),
    ledger: ledger === null ? [] : parseLedger(ledger),
    changelogDate: firstChangelogDate(await readFile($, `${root}/CHANGELOG.md`)),
    hasExplore: (await exists($, `${root}/docs/proposal.md`)) || (await exists($, `${root}/docs/explore/state.json`)),
    hasKickoff: (await exists($, `${root}/docs/architecture.md`)) || (await exists($, `${root}/.kickoff/state.json`)),
    hasAso: await exists($, `${root}/aso/.pipeline-state.json`),
    scannedAtMs: now,
  }
  // Only a change is written: a write redraws the pane, and most scans find nothing new.
  const same = (a: ProjectFacts, b: ProjectFacts) => JSON.stringify({ ...a, scannedAtMs: 0 }) === JSON.stringify({ ...b, scannedAtMs: 0 })
  if (!same(await read($, facts), next)) await update($, facts, () => next)
  return next
}

function stopRescan() {
  rescanTimer?.cancel()
  rescanTimer = null
}

function scheduleRescan($: $) {
  stopRescan()
  rescanTimer = $.clock.after(RESCAN_MS, () => {
    rescanTimer = null
    void rescanTick($)
  })
}

async function rescanTick($: $) {
  try {
    if (!(await canDraw($)) || !(await read($, ui)).isOpen) return
    await scanFacts($)
  } catch (err) {
    debug($, 'rescanTick', err)
  }
  scheduleRescan($)
}

async function boardCommand($: $, arg: string): Promise<string> {
  if (arg === 'off') {
    stopRescan()
    await patchUi($, { isOpen: false })
    await $.ui.close({ id: PANE })
    return 'Board pane closed.'
  }
  if (arg !== '' && !TABS.includes(arg as Tab)) return `Usage: /nextc-board [${TABS.join(' | ')} | off]`
  const now = await $.clock.now()
  const f = await scanFacts($)
  if (!(await canDraw($))) return boardReport(f, now)
  const opened = await $.ui.open({ id: PANE, title: f.name === '' ? 'board' : f.name })
  if (!opened.isPlaced) {
    await $.ui.close({ id: PANE })
    return `No room for a pane in this window, so here is the board as text.\n${boardReport(f, now)}`
  }
  await update($, ui, (u) => ({ isOpen: true, isCollapsed: false, tab: arg === '' ? u?.tab ?? 'overview' : (arg as Tab) }))
  scheduleRescan($)
  return `Board pane open. ${summaryLine(f)}`
}

export const register: Register = (on, options) => {
  isTaskTypeaheadOn = options.task_typeahead !== false

  on('session.start', async ($, e, next) => {
    try {
      await $.command.register({
        name: 'nextc-board',
        description: 'Where the project stands, from its own files: /nextc-board [tasks | quality | off]',
        argumentHint: '[tasks | quality | off]',
        immediate: true,
      })
    } catch (err) {
      // A name another plugin already holds: the pane stays unreachable, the typeahead still works.
      debug($, 'command.register', err)
    }
    // A reload keeps $.state but drops timers: resume re-scanning an open pane.
    try {
      if (e.surface !== null && (await read($, ui)).isOpen) scheduleRescan($)
    } catch (err) {
      debug($, 'session.start resume', err)
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('session.end', async ($, e, next) => {
    // /clear and a resume start another conversation: the pane closes and the facts are read afresh.
    if (e.reason === 'clear' || e.reason === 'resume') {
      try {
        stopRescan()
        await update($, ui, () => ({ isOpen: false, isCollapsed: false, tab: 'overview' as Tab }))
        await update($, facts, () => emptyFacts())
        await $.ui.close({ id: PANE })
      } catch (err) {
        debug($, 'session.end', err)
      }
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // "#" in the prompt box lists the open tasks of docs/tasks.md; taking one writes its text.
  on('prompt.autocomplete', { token: /^#/ }, async ($, e, next) => {
    const base = await next(e)
    if (!isTaskTypeaheadOn) return base
    try {
      const mine = taskSuggestions(await openTasks($), e.token)
      return mine.length === 0 ? base : { suggestions: [...base.suggestions, ...mine] }
    } catch (err) {
      debug($, 'prompt.autocomplete', err)
      return base
    }
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'nextc-board' }, async ($, e) => {
    try {
      return { text: await boardCommand($, e.args.trim()) }
    } catch (err) {
      debug($, 'nextc-board', err)
      return { text: 'The board hit a problem. Try again, or run with --debug for details.' }
    }
  })

  on('ui.close', { id: PANE }, async ($, e, next) => {
    const closed = await next(e)
    if (e.origin.kind === 'person') {
      stopRescan()
      await patchUi($, { isOpen: false })
    }
    return closed
  }).catch(($, e, next) => next(e))

  // The board pane: a header, the path from idea to store, then bordered blocks. Colour is
  // kept for what needs attention (the warning tone); everything else is plain or dim.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const f = await read($, facts)
    const state = await read($, ui)
    const now = await $.clock.now()
    const width = Math.max(24, e.props.bodyColumns)
    if (state.isCollapsed) {
      return (
        <Box flexDirection="row">
          <Text wrap="truncate-end" dimColor>{truncate(summaryLine(f), Math.max(10, width - 12))}</Text>
          <Text> </Text>
          <Button key="expand" label="Expand" onPress={() => patchUi($, { isCollapsed: false })} />
        </Box>
      )
    }
    const line = (l: Line) => (
      <Text wrap="truncate-end" weight={l.tone === 'strong' ? 'semibold' : undefined} color={l.tone === 'warn' ? 'warning' : undefined} dimColor={l.tone === 'dim'}>{l.text}</Text>
    )
    const block = (b: Block, w: number) => (
      <Box key={b.key} flexDirection="column" borderStyle="round" borderDimColor paddingX={1} width={w}>
        <Text dimColor>{b.title}</Text>
        {b.lines.map(line)}
      </Box>
    )
    const blocks = boardBlocks(f, state.tab, width, now)
    const isTwo = width >= TWO_COLUMNS_FROM && state.tab === 'overview'
    const half = Math.floor((width - 1) / 2)
    const narrow = blocks.filter((b) => !b.isWide)
    const wide = blocks.filter((b) => b.isWide)
    const task = nextTask(f)
    return (
      <Box flexDirection="column">
        {headerLines(f, width).map(line)}
        {isTwo ? (
          <Box flexDirection="row" columnGap={1}>
            <Box flexDirection="column">{narrow.slice(0, 1).map((b) => block(b, half))}</Box>
            <Box flexDirection="column">{narrow.slice(1).map((b) => block(b, half))}</Box>
          </Box>
        ) : (
          <Box flexDirection="column">{narrow.map((b) => block(b, width))}</Box>
        )}
        {wide.map((b) => block(b, width))}
        <Box flexDirection="row" columnGap={1}>
          {TABS.map((t, i) => (
            <Button key={`tab-${t}`} label={t} hotkey={String(i + 1)} dimColor={t !== state.tab} onPress={() => patchUi($, { tab: t })} />
          ))}
          {task !== null && <Button key="next-task" label="next task" onPress={() => pressAction($, () => fillPrompt($, NEXT_TASK_REQUEST, ''), 'nextc-board', 'The next-task request could not be put in the prompt box.')} />}
          <Button key="refresh" label="refresh" onPress={() => scanFacts($).then(() => undefined, (err) => debug($, 'refresh board', err))} />
          <Button key="collapse" label="collapse" onPress={() => patchUi($, { isCollapsed: true })} />
        </Box>
      </Box>
    )
  })
}
