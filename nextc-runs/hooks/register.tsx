// nextc-runs: long-running work. An autopilot run monitor (/nextc-autopilot-watch, a pane or a
// band), the project runs that the build, explore, ASO and kickoff skills record
// (/nextc-runs), a card under build commands and one notice when something long finishes.
// It never denies, rewrites or approves a call, never calls a model, never sends a prompt and
// opens a pane only on its commands. Its one write is the STOP file, behind a confirm step.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { RunView } from '../types'
import { canDraw, truncate } from './kit/base'
import { fitRow } from './kit/row'
import { buildCard, isBuildCommand, noteBuildEnd, noteBuildStart, runForCall } from './lib/build'
import {
  DONE_GAP_MS,
  activeRunIds,
  agentsDoneText,
  autopilotEndedText,
  doneAfterMs,
  doneNoticeOf,
  endedRuns,
  runDoneText,
  turnDoneText,
  type DoneNotice,
} from './lib/done'
import { STOP_QUESTION, bandParts, listText, paneRows, textReport } from './lib/format'
import { runItems } from './lib/items'
import { alertsOf, isLiveState, isRunId, pickLiveRun, recentRuns, runDirOf, stopPathOf } from './lib/runs'
import { autopilotSource, liveRuns, pickRun, runReport, runsText } from './lib/sources'
import { debug, homeOf, listRuns, readRun } from './monitor'
import { scanProjects } from './projects'

type $ = EngineInterface

const PANE = 'runs-autopilot'
const RUN_PANE = 'runs-project'
// MAGIC: matches the launcher's own 5 s status tick; faster only re-reads an unchanged file.
const REFRESH_MS = 5000
const LIST_LIMIT = 10
// MAGIC: project files are checked every 15 s while a run is live (a build's "quiet" counter
// moves by the minute, so faster buys nothing) and every 60 s while nothing is.
const SCAN_LIVE_MS = 15_000
const SCAN_IDLE_MS = 60_000
// MAGIC: the first scan waits a second, so it never lands inside the draw that asked for it.
const SCAN_FIRST_MS = 1000
const DONE_SOUND = 'sounds/done.wav'
const RUN_KINDS = ['build', 'explore', 'idea', 'aso', 'kickoff']
const USAGE = '/nextc-runs [watch [build|explore|idea|aso|kickoff] | off]'

// Change a tag when the value's fields change: it declines what an earlier version stored.
const watch = atom({ plugin: 'nextc-runs', key: 'watch' } as const, null, { shape: 'watch-1' })
const view = atom({ plugin: 'nextc-runs', key: 'view' } as const, null, { shape: 'view-1' })
const confirmStop = atom({ plugin: 'nextc-runs', key: 'confirmStop' } as const, false)
const alerted = atom({ plugin: 'nextc-runs', key: 'alerted' } as const, {}, { shape: 'alerted-1' })
const projects = atom({ plugin: 'nextc-runs', key: 'projects' } as const, { runs: [], scannedAtMs: null, watchId: null }, { shape: 'projects-1' })
// Ids of the runs that were running or quiet at the last scan, and whether the run pane is collapsed.
const seen = atom({ plugin: 'nextc-runs', key: 'seen' } as const, { activeIds: [], isCollapsed: false }, { shape: 'seen-1' })
const buildCalls = atom({ plugin: 'nextc-runs', key: 'buildCalls' } as const, {}, { shape: 'buildCalls-1' })
const agentWork = atom({ plugin: 'nextc-runs', key: 'agentWork' } as const, { sinceMs: null }, { shape: 'agentWork-1' })

const STALE_TEXT = (id: string) => `Autopilot ${id}: no status update for over 2 minutes; the run may be stuck.`

// Module variables reset on a hot reload; register() sets them again and session.start
// restarts the timers for what is still being watched.
let ticker: Timer | null = null
let scanTimer: Timer | null = null
let isBandCollapsed = false
let isBuildCardOn = true
let notice: DoneNotice = doneNoticeOf(undefined)
let doneMs = doneAfterMs(undefined)
let lastDoneAtMs = 0

const SEEN_EMPTY = { activeIds: [], isCollapsed: false }
const setCollapsed = ($: $, isCollapsed: boolean) => update($, seen, (cur) => ({ ...(cur ?? SEEN_EMPTY), isCollapsed }))
const setWatchId = ($: $, watchId: string | null) => update($, projects, (cur) => ({ ...(cur ?? { runs: [], scannedAtMs: null }), watchId }))

function stopTicker() {
  ticker?.cancel()
  ticker = null
}

// ─── autopilot run ──────────────────────────────────────────────────

async function announce($: $, next: RunView) {
  const conditions = alertsOf(next)
  const before = (await read($, alerted))[next.runId] ?? []
  const fresh = conditions.filter((c) => !before.includes(c))
  if (fresh.length === 0) return
  await update($, alerted, (all) => ({ ...all, [next.runId]: [...before, ...fresh] }))
  for (const c of fresh) {
    if (c === 'stale') $.ui.toast(STALE_TEXT(next.runId))
    else if (c === 'ended') await notifyDone($, autopilotEndedText(next.runId))
  }
}

async function refresh($: $) {
  try {
    const w = await read($, watch)
    if (w === null || !(await canDraw($))) return stopTicker()
    if (w.mode === 'band' && isBandCollapsed) return
    if (w.mode === 'pane') {
      const pane = (await $.ui.panes()).find((p) => p.id === PANE)
      if (pane === undefined) {
        stopTicker()
        await update($, watch, () => null)
        return
      }
      // A pane behind another pane's tab is not read until it is shown again.
      if (!pane.isShown) return
    }
    const home = await homeOf($)
    if (home === null) return stopTicker()
    const next = await readRun($, home, w.runId, await $.clock.now())
    // ORDER: /nextc-autopilot-watch may switch the run while the read is pending; a result for
    // the run no longer watched must not replace the view, or Stop would name one run and stop another.
    if ((await read($, watch))?.runId !== w.runId) return
    await update($, view, () => next)
    await announce($, next)
    // A run that is no longer live shows its final state once; nothing changes after that.
    if (!isLiveState(next.state)) stopTicker()
  } catch (err) {
    debug($, 'refresh', err)
  }
}

function startTicker($: $) {
  if (ticker === null) ticker = $.clock.every(REFRESH_MS, () => void refresh($))
}

async function stopWatching($: $) {
  stopTicker()
  await update($, watch, () => null)
  await update($, confirmStop, () => false)
  await $.ui.close({ id: PANE })
}

async function requestStop($: $) {
  try {
    await update($, confirmStop, () => false)
    const w = await read($, watch)
    const home = await homeOf($)
    if (w === null || home === null || !isRunId(w.runId)) return
    // SECURITY: the confirm question names view.runId; the STOP file goes to watch.runId. They must
    // be the same run, or the person confirms one run and stops another.
    if ((await read($, view))?.runId !== w.runId) {
      $.ui.toast('The watched run just changed. Press Stop again to confirm.')
      return
    }
    const dir = runDirOf(home, w.runId)
    const stopFile = stopPathOf(home, w.runId)
    if (dir === null || stopFile === null) return
    // SECURITY: the STOP file is written only into an existing run folder that holds a lock,
    // so this never creates a directory or touches a run that is not running.
    const folder = await $.fs.stat(dir).catch(() => undefined)
    if (folder?.kind !== 'dir' || !(await $.fs.exists(`${dir}/lock`))) {
      $.ui.toast(`Run ${w.runId} is not running, so there is nothing to stop.`)
      return
    }
    if (await $.fs.exists(stopFile)) {
      $.ui.toast(`Run ${w.runId} is already stopping.`)
      return
    }
    // EXTERNAL: autopilot-hooks.mjs checks only that this file exists; content is ignored.
    await $.fs.write(stopFile, '')
    $.ui.toast(`Stop requested for ${w.runId}. It ends after the current tool call.`)
    startTicker($)
    await refresh($)
  } catch (err) {
    debug($, 'requestStop', err)
    $.ui.toast('Could not create the STOP file. Run: touch ~/.claude/autopilot/<run-id>/STOP')
  }
}

async function startWatching($: $, runId: string): Promise<string> {
  const home = await homeOf($)
  if (home === null) return 'Could not find your home folder, so no autopilot runs can be read.'
  const first = await readRun($, home, runId, await $.clock.now())
  if (first.state === 'missing') return `No autopilot run named ${runId}. /nextc-autopilot-watch list shows recent runs.`
  if (!(await canDraw($))) return textReport(first, first.checkedAtMs)

  await update($, view, () => first)
  await update($, confirmStop, () => false)
  // Conditions already true when watching starts are on screen; only later ones are announced.
  await update($, alerted, (all) => ({ ...all, [runId]: alertsOf(first) }))
  const opened = await $.ui.open({ id: PANE, title: `autopilot ${runId}` })
  const mode = opened.isPlaced ? 'pane' : 'band'
  // A pane that cannot be placed now would appear later beside the band; close it.
  if (!opened.isPlaced) await $.ui.close({ id: PANE })
  await update($, watch, () => ({ runId, mode }))
  if (isLiveState(first.state)) startTicker($)
  else stopTicker()
  return mode === 'pane' ? `Watching autopilot ${runId} in a pane.` : `Watching autopilot ${runId} above the prompt (no room for a pane).`
}

// ─── project runs ───────────────────────────────────────────────────

async function isScanWanted($: $): Promise<boolean> {
  return !isBandCollapsed || (await read($, projects)).watchId !== null
}

function stopScanner() {
  scanTimer?.cancel()
  scanTimer = null
}

function scheduleScan($: $, ms: number) {
  stopScanner()
  scanTimer = $.clock.after(ms, () => {
    scanTimer = null
    void scanTick($)
  })
}

// Starts the slow scan when nothing is scheduled; a no-op while one is.
function ensureScanner($: $) {
  if (scanTimer === null) scheduleScan($, SCAN_FIRST_MS)
}

async function scanNow($: $) {
  const now = await $.clock.now()
  const runs = await scanProjects($, now)
  await update($, projects, (cur) => ({ runs, scannedAtMs: now, watchId: cur?.watchId ?? null }))
  return runs
}

async function scanTick($: $) {
  try {
    if (!(await canDraw($)) || !(await isScanWanted($))) return stopScanner()
    const runs = await scanNow($)
    const before = await read($, seen)
    for (const run of endedRuns(before.activeIds, runs)) await notifyDone($, runDoneText(run))
    await update($, seen, (cur) => ({ ...(cur ?? SEEN_EMPTY), activeIds: activeRunIds(runs) }))
    const now = await $.clock.now()
    scheduleScan($, liveRuns(runs, now).length > 0 ? SCAN_LIVE_MS : SCAN_IDLE_MS)
  } catch (err) {
    debug($, 'scanTick', err)
    scheduleScan($, SCAN_IDLE_MS)
  }
}

// ─── done notice and build card ─────────────────────────────────────

// A toast and one short chime when something long finishes; done_notice picks which of the two.
async function notifyDone($: $, text: string) {
  try {
    if ((!notice.isToast && !notice.isSound) || !(await canDraw($))) return
    const now = await $.clock.now()
    if (now - lastDoneAtMs < DONE_GAP_MS) return
    lastDoneAtMs = now
    if (notice.isToast) $.ui.toast(text)
    if (!notice.isSound) return
    // Not awaited: the call resolves when the clip ends, and nothing waits for a sound.
    void $.audio.play({ asset: DONE_SOUND }).catch((err) => debug($, 'done sound', err))
  } catch (err) {
    debug($, 'notifyDone', err)
  }
}

async function runsCommand($: $, args: string): Promise<string> {
  const [sub = '', rest = ''] = args.trim().split(/\s+(.*)/s)
  const arg = rest.trim()
  const now = await $.clock.now()
  if (sub === '') return runsText(await scanNow($), now)
  if (sub === 'off' || (sub === 'watch' && arg === 'off')) {
    await setWatchId($, null)
    await $.ui.close({ id: RUN_PANE })
    return 'Project run pane closed.'
  }
  if (sub !== 'watch') return `Usage: ${USAGE}`
  if (arg !== '' && !RUN_KINDS.includes(arg)) return `"${truncate(arg, 20)}" is not a run kind. Kinds: ${RUN_KINDS.join(', ')}.`
  const runs = await scanNow($)
  const run = pickRun(runs, arg, now)
  if (run === null) return arg === '' ? `Nothing to watch, so no pane was opened. ${runsText(runs, now)} For an autopilot run use /nextc-autopilot-watch.` : `No ${arg} run found in this project. /nextc-runs lists what there is.`
  if (!(await canDraw($))) return runReport(run, now)
  // ORDER: the pane's first render reads watchId, so it is set before the pane opens.
  await update($, projects, (cur) => ({ ...(cur ?? { runs, scannedAtMs: now }), watchId: run.id }))
  const opened = await $.ui.open({ id: RUN_PANE, title: run.title })
  if (!opened.isPlaced) {
    await setWatchId($, null)
    await $.ui.close({ id: RUN_PANE })
    return `No room for a pane in this window, so here is the run as text.\n${runReport(run, now)}`
  }
  await setCollapsed($, false)
  ensureScanner($)
  return `Watching ${run.title} in a pane.`
}

export const register: Register = (on, options) => {
  isBuildCardOn = options.build_card !== false
  notice = doneNoticeOf(options.done_notice)
  doneMs = doneAfterMs(options.done_after_seconds)

  on('session.start', async ($, e, next) => {
    try {
      await $.command.register({
        name: 'nextc-autopilot-watch',
        description: 'Watch an autopilot run: /nextc-autopilot-watch [run-id | list | off]',
        argumentHint: '[run-id | list | off]',
        immediate: true,
      })
    } catch (err) {
      // A name another plugin already holds: the monitor stays unreachable, the rest works.
      debug($, 'command.register', err)
    }
    try {
      await $.command.register({
        name: 'nextc-runs',
        description: 'Project runs (build, explore, ASO, kickoff): /nextc-runs [watch [kind] | off]',
        argumentHint: '[watch [kind] | off]',
        immediate: true,
      })
    } catch (err) {
      debug($, 'command.register runs', err)
    }
    // A reload keeps $.state but drops timers: resume refreshing a run still being watched.
    try {
      const w = await read($, watch)
      const v = await read($, view)
      if (w !== null && e.surface !== null && (v === null || isLiveState(v.state))) startTicker($)
    } catch (err) {
      debug($, 'session.start resume', err)
    }
    // Nothing is read and no timer starts where no surface draws (`claude -p`, the SDK).
    if (e.surface !== null) ensureScanner($)
    return next(e)
  })

  on('session.end', async ($, e, next) => {
    // /clear and a resume start another conversation: its runs and builds start from nothing.
    if (e.reason === 'clear' || e.reason === 'resume') {
      try {
        stopTicker()
        stopScanner()
        await update($, watch, () => null)
        await update($, view, () => null)
        await update($, confirmStop, () => false)
        await update($, alerted, () => ({}))
        await update($, projects, () => ({ runs: [], scannedAtMs: null, watchId: null }))
        await update($, seen, () => SEEN_EMPTY)
        await update($, buildCalls, () => ({}))
        await update($, agentWork, () => ({ sinceMs: null }))
        await $.ui.close({ id: PANE })
        await $.ui.close({ id: RUN_PANE })
      } catch (err) {
        debug($, 'session.end', err)
      }
    }
    return next(e)
  })

  // The build card: one dim line under a build command's own row. The row itself is the
  // engine's, drawn unchanged above it.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const command = (e.props.input as { command?: unknown } | null)?.command
    if (!isBuildCardOn || e.props.tool !== 'Bash' || !isBuildCommand(command)) return next(e)
    const row = await next(e)
    const calls = await read($, buildCalls)
    const call = calls[e.props.tool_use_id]
    // A build command from before this mod loaded has no times: its row stays as it was.
    if (call === undefined) return row
    const { Box, Text } = $.ui.resolve(e)
    const now = await $.clock.now()
    const isNewest = Object.values(calls).every((c) => c.startedAtMs <= call.startedAtMs)
    // The buildlog describes the latest build only, so an older command's card gets its times alone.
    const run = isNewest ? runForCall(pickRun((await read($, projects)).runs, 'build', now), call) : null
    const card = buildCard({ call, run, now, isRunning: e.props.isRunning, isErrored: e.props.isErrored, isInterrupted: e.props.isInterrupted })
    return (
      <Box flexDirection="column">
        {row}
        <Text color={card.isWarning ? 'warning' : undefined} dimColor={!card.isWarning}>{`  ⎿ ${card.text}`}</Text>
      </Box>
    )
  })

  on('command.run', { command: 'nextc-autopilot-watch' }, async ($, e) => {
    try {
      const arg = e.args.trim()
      if (arg === 'off') {
        await stopWatching($)
        return { text: 'Autopilot monitor closed.' }
      }
      const home = await homeOf($)
      if (home === null) return { text: 'Could not find your home folder, so no autopilot runs can be read.' }
      const now = await $.clock.now()
      if (arg === 'list') {
        const runs = recentRuns(await listRuns($, home), LIST_LIMIT)
        const rows = []
        for (const summary of runs) rows.push({ summary, view: await readRun($, home, summary.runId, now) })
        return { text: listText(rows, now) }
      }
      if (arg !== '') {
        if (!isRunId(arg)) return { text: `"${truncate(arg, 40)}" is not an autopilot run id. /nextc-autopilot-watch list shows recent runs.` }
        return { text: await startWatching($, arg) }
      }
      const live = pickLiveRun(await listRuns($, home), now)
      if (live === null) return { text: 'No autopilot run is running now. /nextc-autopilot-watch list shows recent runs.' }
      return { text: await startWatching($, live) }
    } catch (err) {
      debug($, 'command.run', err)
      return { text: 'The autopilot monitor hit a problem reading the run. Try again, or run with --debug for details.' }
    }
  })

  on('command.run', { command: 'nextc-runs' }, async ($, e) => {
    try {
      return { text: await runsCommand($, e.args) }
    } catch (err) {
      debug($, 'runs', err)
      return { text: 'The runs monitor hit a problem. Try again, or run with --debug for details.' }
    }
  })

  on('ui.close', { id: PANE }, async ($, e, next) => {
    const closed = await next(e)
    if (e.origin.kind === 'person') {
      stopTicker()
      await update($, watch, () => null)
    }
    return closed
  }).catch(($, e, next) => next(e))

  on('ui.close', { id: RUN_PANE }, async ($, e, next) => {
    const closed = await next(e)
    if (e.origin.kind === 'person') await setWatchId($, null)
    return closed
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const v = await read($, view)
    const isConfirming = await read($, confirmStop)
    const width = Math.max(20, e.props.bodyColumns)
    if (v === null) {
      return (
        <Box flexDirection="column">
          <Text dimColor>No run is being watched. Use /nextc-autopilot-watch [run-id].</Text>
        </Box>
      )
    }
    const rows = paneRows(v, v.checkedAtMs)
    const labelWidth = Math.max(...rows.map((r) => r.label.length))
    const canStop = v.state === 'running' || v.state === 'stale'
    return (
      <Box flexDirection="column">
        <Text weight="semibold">{truncate(v.runId, width)}</Text>
        {rows.map((r) => (
          <Text color={r.isWarning ? 'warning' : undefined} dimColor={r.isDim && !r.isWarning}>
            {truncate(`${r.label.padEnd(labelWidth)}  ${r.value}`, width)}
          </Text>
        ))}
        {isConfirming ? (
          <Box flexDirection="column">
            <Text>{STOP_QUESTION(v.runId)}</Text>
            <Box flexDirection="row">
              <Button key="stop-confirm" label="Stop run" onPress={() => requestStop($)} />
              <Button key="stop-cancel" label="Cancel" onPress={() => update($, confirmStop, () => false)} />
            </Box>
          </Box>
        ) : (
          <Box flexDirection="row">
            {canStop && <Button key="stop" label="Stop" onPress={() => update($, confirmStop, () => true)} />}
            <Button key="close" label="Close" onPress={() => stopWatching($)} />
          </Box>
        )}
      </Box>
    )
  })

  // The project run pane: the autopilot pane's layout, read-only, with nothing to stop. It
  // collapses to one line on the person's press instead of closing.
  on('ui.render', { component: 'Pane', requestId: RUN_PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const pr = await read($, projects)
    const { isCollapsed } = await read($, seen)
    const width = Math.max(20, e.props.bodyColumns)
    const run = pr.runs.find((r) => r.id === pr.watchId)
    if (run === undefined) {
      const close = () => setWatchId($, null).then(() => $.ui.close({ id: RUN_PANE }))
      return (
        <Box flexDirection="column">
          <Text dimColor>No project run is being watched. /nextc-runs lists what there is.</Text>
          <Button key="close" label="Close" onPress={close} />
        </Box>
      )
    }
    const isWarning = run.state === 'stale' || run.state === 'failed'
    if (isCollapsed) {
      const line = [run.title, run.state, ...(run.step === null ? [] : [run.step])].join(' · ')
      return (
        <Box flexDirection="row">
          <Text wrap="truncate-end" color={isWarning ? 'warning' : undefined} dimColor={!isWarning}>{truncate(line, Math.max(10, width - 12))}</Text>
          <Text> </Text>
          <Button key="expand" label="Expand" onPress={() => setCollapsed($, false)} />
        </Box>
      )
    }
    const labelWidth = Math.max(5, ...run.facts.map((f) => f.label.length))
    return (
      <Box flexDirection="column">
        <Text weight="semibold">{truncate(run.title, width)}</Text>
        <Text color={isWarning ? 'warning' : undefined} dimColor={!isWarning}>
          {truncate(`${'state'.padEnd(labelWidth)}  ${run.state}`, width)}
        </Text>
        {run.facts.map((f) => (
          <Text color={f.isWarning ? 'warning' : undefined}>{truncate(`${f.label.padEnd(labelWidth)}  ${f.value}`, width)}</Text>
        ))}
        <Box flexDirection="row">
          <Button key="collapse" label="Collapse" onPress={() => setCollapsed($, true)} />
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    isBandCollapsed = e.props.isCollapsed
    if (e.props.hasSurvey) return next(e)
    const w = await read($, watch)
    const v = await read($, view)
    const isAutopilotBand = w !== null && w.mode === 'band' && v !== null
    if (!isBandCollapsed) ensureScanner($)
    const now = await $.clock.now()
    const live = liveRuns((await read($, projects)).runs, now)
    // An autopilot run watched in a pane is one more segment of the row.
    if (w !== null && w.mode === 'pane' && v !== null) live.push(...liveRuns([autopilotSource(v)], now))
    if (live.length === 0 && !isAutopilotBand) return next(e)
    const { Box, Text, Button } = $.ui.resolve(e)
    const rows = []

    if (live.length > 0) {
      const fitted = fitRow(runItems(live), Math.max(20, e.props.bodyColumns))
      rows.push(
        <Box flexDirection="row">
          {fitted.parts.map((part) => (
            <Text wrap="truncate-end" color={part.isWarning ? 'warning' : undefined} dimColor={!part.isWarning}>{part.text}</Text>
          ))}
        </Box>,
      )
    }

    if (isAutopilotBand) {
      const isConfirming = await read($, confirmStop)
      if (isConfirming) {
        rows.push(
          <Box flexDirection="row">
            <Text>{truncate(STOP_QUESTION(v.runId), Math.max(10, e.props.bodyColumns - 24))} </Text>
            <Button key="stop-confirm" label="Stop run" onPress={() => requestStop($)} />
            <Button key="stop-cancel" label="Cancel" onPress={() => update($, confirmStop, () => false)} />
          </Box>,
        )
      } else {
        const canStop = v.state === 'running' || v.state === 'stale'
        const room = Math.max(10, e.props.bodyColumns - (canStop ? 20 : 11))
        let left = room
        const parts = bandParts(v, v.checkedAtMs).flatMap((part, i) => {
          const text = truncate(`${i === 0 ? '' : ' · '}${part.text}`, left)
          left -= text.length
          return text.length === 0 ? [] : [<Text color={part.isWarning ? 'warning' : undefined} dimColor={!part.isWarning}>{text}</Text>]
        })
        rows.push(
          <Box flexDirection="row">
            {parts}
            <Text> </Text>
            {canStop && <Button key="stop" label="Stop" onPress={() => update($, confirmStop, () => true)} />}
            <Button key="close" label="Close" onPress={() => stopWatching($)} />
          </Box>,
        )
      }
    }

    return rows.length === 1 ? rows[0]! : <Box flexDirection="column">{rows}</Box>
  })

  // Observed only: the call and its result pass through unchanged.
  // ASSUMPTION: a tool.call event carries the tool's input fields flat (command,
  // run_in_background), as this build's tool types declare.
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const input = e as unknown as { command?: unknown; run_in_background?: unknown; tool_use_id?: unknown }
    if (!isBuildCardOn || typeof input.tool_use_id !== 'string' || !isBuildCommand(input.command)) return next(e)
    const id = input.tool_use_id
    const isBackground = input.run_in_background === true
    try {
      const now = await $.clock.now()
      await update($, buildCalls, (c) => noteBuildStart(c ?? {}, id, now, isBackground))
      // The buildlog is read right away, so the card does not wait for the next scan. Not
      // awaited: the command and its result never wait for a file read.
      void canDraw($)
        .then(async (can) => {
          if (!can) return
          await scanNow($)
          ensureScanner($)
        })
        .catch((err) => debug($, 'build scan', err))
    } catch (err) {
      debug($, 'tool.call build start', err)
    }
    const ran = await next(e)
    try {
      const ended = await $.clock.now()
      await update($, buildCalls, (c) => noteBuildEnd(c ?? {}, id, ended))
    } catch (err) {
      debug($, 'tool.call build end', err)
    }
    return ran
  }).catch(($, e, next) => next(e))

  on('agent.spawn', async ($, e, next) => {
    const spawned = await next(e)
    try {
      if (spawned.deny === undefined && (await canDraw($))) {
        const now = await $.clock.now()
        await update($, agentWork, (cur) => (cur?.sinceMs == null ? { sinceMs: now } : cur))
      }
    } catch (err) {
      debug($, 'agent.spawn observe', err)
    }
    return spawned
  }).catch(($, e, next) => next(e))

  // A turn ending in any loop is when an agent finishes. On the main loop it is also the end
  // of a long turn.
  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    try {
      if (!(await canDraw($))) return done
      if (e.agentId === undefined && !e.isAborted && e.reason === 'answer' && e.durationMs >= doneMs) await notifyDone($, turnDoneText(e.durationMs))
      const work = await read($, agentWork)
      if (work.sinceMs !== null) {
        const agents = await $.agent.list()
        const isWorking = agents.some((a) => a.status === 'running' || a.status === 'pending' || a.status === 'waiting')
        if (!isWorking) {
          const now = await $.clock.now()
          await update($, agentWork, () => ({ sinceMs: null }))
          // A fan-out that took seconds is not worth a chime: the same bar as a long turn applies.
          if (now - work.sinceMs >= doneMs) await notifyDone($, agentsDoneText)
        }
      }
    } catch (err) {
      debug($, 'turn.complete observe', err)
    }
    return done
  })
}
