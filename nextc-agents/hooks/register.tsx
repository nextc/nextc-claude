// nextc-agents: an agents pane on /nextc-crew (who works on what, for how long, how far along)
// and one summary row above the prompt while agents exist. It only observes: a tool call, an
// agent spawn and a turn end pass through unchanged. Nothing opens or collapses by itself.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { Crew } from '../types'
import { canDraw, logDebug, truncate } from './kit/base'
import { fitRow } from './kit/row'
import type { Item } from './kit/row'
import {
  agentsText,
  applyTaskCreate,
  applyTaskList,
  applyTaskUpdate,
  applyTodos,
  crewLines,
  crewReport,
  emptyCrew,
  hasAgents,
  isQuiet,
  recordSpawn,
  recordTool,
  setRoster,
  summaryLine,
  tasksText,
  toolLabel,
} from './lib/crew'

type $ = EngineInterface

function debug($: $, where: string, err: unknown) {
  logDebug($, 'nextc-agents', where, err)
}

const COMMAND = 'nextc-crew'
const CREW_PANE = 'crew'
// MAGIC: the roster and the activity ages are re-read this often while the pane is open and an agent works.
const CREW_REFRESH_MS = 5000
const TASK_TOOLS = ['TaskCreate', 'TaskUpdate', 'TaskList', 'TodoWrite']

// Change a tag when the value's fields change: it declines what an earlier version stored.
const crew = atom({ plugin: 'nextc-agents', key: 'crew' } as const, emptyCrew(), { shape: 'crew-2' })

let crewTimer: Timer | null = null
let crewRun: Promise<unknown> = Promise.resolve()

function stopCrewTimer() {
  crewTimer?.cancel()
  crewTimer = null
}

async function openCrewPane($: $): Promise<boolean> {
  const opened = await $.ui.open({ id: CREW_PANE, title: 'agents' })
  // A pane that cannot be placed now would appear later by itself; close it.
  if (!opened.isPlaced) await $.ui.close({ id: CREW_PANE })
  return opened.isPlaced
}

// ORDER: refreshes run one at a time. Spawn hooks, turn ends, the command and the timer all call
// this, and two overlapping runs would let the older roster overwrite the newer one.
function refreshCrew($: $): Promise<Crew> {
  const run = crewRun.then(() => doRefreshCrew($), () => doRefreshCrew($))
  crewRun = run.catch(() => undefined)
  return run
}

// The timer follows the stored value: it runs only while the pane is open and something works.
async function syncCrewTimer($: $, now: number): Promise<Crew> {
  const cur = await read($, crew)
  if (cur.isOpen && !isQuiet(cur, now)) {
    if (crewTimer === null) crewTimer = $.clock.every(CREW_REFRESH_MS, () => void refreshCrew($).catch((err) => debug($, 'crew tick', err)))
  } else stopCrewTimer()
  return cur
}

async function doRefreshCrew($: $): Promise<Crew> {
  const agents = await $.agent.list()
  const now = await $.clock.now()
  await update($, crew, (c) => setRoster(c ?? emptyCrew(), agents))
  return syncCrewTimer($, now)
}

// ASSUMPTION: a tool.call event carries the tool's input fields flat (taskId, owner, status,
// todos) and the task tools answer { task }, { success } and { tasks }, as this build's tool
// types declare. A different shape is ignored, not an error.
async function observeTool($: $, e: { tool: string; agentId?: string }, result: unknown) {
  const input = e as unknown as Record<string, unknown>
  if (e.tool === 'TaskCreate') await update($, crew, (c) => applyTaskCreate(c ?? emptyCrew(), result))
  else if (e.tool === 'TaskUpdate') await update($, crew, (c) => applyTaskUpdate(c ?? emptyCrew(), input, result))
  else if (e.tool === 'TaskList') await update($, crew, (c) => applyTaskList(c ?? emptyCrew(), result))
  else if (e.tool === 'TodoWrite' && e.agentId !== undefined) await update($, crew, (c) => applyTodos(c ?? emptyCrew(), e.agentId!, input.todos))
}

async function crewCommand($: $, arg: string): Promise<string> {
  if (arg === 'off') {
    stopCrewTimer()
    await update($, crew, (c) => ({ ...(c ?? emptyCrew()), isOpen: false }))
    await $.ui.close({ id: CREW_PANE })
    return 'Agents pane closed.'
  }
  if (arg !== '') return `Usage: /${COMMAND} [off]`
  const now = await $.clock.now()
  const cur = await refreshCrew($)
  if (!(await canDraw($))) return crewReport(cur, now)
  if (!(await openCrewPane($))) return `No room for a pane in this window, so here are the agents as text.\n${crewReport(cur, now)}`
  await update($, crew, (c) => ({ ...(c ?? emptyCrew()), isOpen: true, isCollapsed: false }))
  await syncCrewTimer($, now)
  return `Agents pane open. ${summaryLine(cur, now)}`
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    try {
      await $.command.register({
        name: 'nextc-crew',
        description: 'Agents pane: who is working on what, and the shared task list',
        argumentHint: '[off]',
        immediate: true,
      })
    } catch (err) {
      // A name another plugin already holds: the pane stays unreachable, the row still works.
      debug($, 'command.register', err)
    }
    // A reload keeps $.state but drops timers: resume refreshing an open pane.
    if (e.surface !== null) {
      try {
        await syncCrewTimer($, await $.clock.now())
      } catch (err) {
        debug($, 'session.start timer', err)
      }
    }
    return next(e)
  })

  // /clear and a resume start another conversation: its agents start from zero.
  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear' || e.reason === 'resume') {
      try {
        stopCrewTimer()
        await update($, crew, () => emptyCrew())
        await $.ui.close({ id: CREW_PANE })
      } catch (err) {
        debug($, 'session.end', err)
      }
    }
    return next(e)
  })

  on('command.run', { command: 'nextc-crew' }, async ($, e) => {
    try {
      return { text: await crewCommand($, e.args.trim()) }
    } catch (err) {
      debug($, 'command.run', err)
      return { text: 'The agents pane hit a problem. Try again, or run with --debug for details.' }
    }
  })

  on('ui.close', { id: CREW_PANE }, async ($, e, next) => {
    const closed = await next(e)
    if (e.origin.kind === 'person') {
      stopCrewTimer()
      await update($, crew, (c) => ({ ...(c ?? emptyCrew()), isOpen: false }))
    }
    return closed
  }).catch(($, e, next) => next(e))

  // The agents pane: one or two lines per agent, teams first. Read-only; nothing here reaches
  // an agent. It collapses to one line instead of closing, only when the person presses Collapse.
  on('ui.render', { component: 'Pane', requestId: CREW_PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const c = await read($, crew)
    const now = await $.clock.now()
    const width = Math.max(20, e.props.bodyColumns)
    if (c.isCollapsed) {
      return (
        <Box flexDirection="row">
          <Text wrap="truncate-end" dimColor>{truncate(summaryLine(c, now), Math.max(10, width - 12))}</Text>
          <Text> </Text>
          <Button key="expand" label="Expand" onPress={() => update($, crew, (cur) => ({ ...(cur ?? emptyCrew()), isCollapsed: false }))} />
        </Box>
      )
    }
    return (
      <Box flexDirection="column">
        <Text weight="semibold">{truncate(summaryLine(c, now), width)}</Text>
        {crewLines(c, now, width).map((l) => (
          <Text weight={l.isHead ? 'semibold' : undefined} color={l.isWarning ? 'warning' : undefined} dimColor={l.isDim && !l.isWarning}>{l.text}</Text>
        ))}
        <Box flexDirection="row">
          <Button key="collapse" label="Collapse" onPress={() => update($, crew, (cur) => ({ ...(cur ?? emptyCrew()), isCollapsed: true }))} />
        </Box>
      </Box>
    )
  })

  // One summary row while agents exist and the pane is not showing them. It is drawn from the
  // stored roster; nothing is read here.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const c = await read($, crew)
    if (c.isOpen) return next(e)
    const now = await $.clock.now()
    if (!hasAgents(c, now)) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const tasks = tasksText(c)
    const items: Item[] = [
      { id: 'agents', long: agentsText(c, now), short: null, isWarning: false, isRequired: true },
      ...(tasks === null ? [] : [{ id: 'tasks', long: tasks, short: null, isWarning: false, isRequired: false }]),
      { id: 'hint', long: `/${COMMAND}`, short: null, isWarning: false, isRequired: false },
    ]
    const fitted = fitRow(items, Math.max(20, e.props.bodyColumns))
    return (
      <Box flexDirection="row">
        {fitted.parts.map((part) => (
          <Text wrap="truncate-end" dimColor>{part.text}</Text>
        ))}
      </Box>
    )
  })

  // Every loop's tool calls: what an agent is doing now, and the task lists that give progress.
  // Observed only: the call and its result pass through unchanged.
  on('tool.call', async ($, e, next) => {
    if (e.agentId !== undefined) {
      const agentId = e.agentId
      const label = toolLabel(e.tool, e as unknown as Record<string, unknown>)
      // Not awaited: the note is made while the call runs, and never holds the call up.
      void Promise.all([canDraw($), $.clock.now()])
        .then(async ([isDrawing, now]) => {
          if (isDrawing) await update($, crew, (c) => recordTool(c ?? emptyCrew(), agentId, label, now))
        })
        .catch((err) => debug($, 'tool.call observe', err))
    }
    const ran = await next(e)
    if (!TASK_TOOLS.includes(e.tool)) return ran
    try {
      if (ran.deny === undefined && ran.isError !== true && (await canDraw($))) await observeTool($, e, ran.result)
    } catch (err) {
      debug($, 'tool.call tasks', err)
    }
    return ran
  }).catch(($, e, next) => next(e))

  on('agent.spawn', async ($, e, next) => {
    const spawned = await next(e)
    try {
      if (spawned.deny === undefined && spawned.agentId !== undefined && (await canDraw($))) {
        const now = await $.clock.now()
        await update($, crew, (c) => recordSpawn(c ?? emptyCrew(), spawned.agentId!, now))
        await refreshCrew($)
      }
    } catch (err) {
      debug($, 'agent.spawn observe', err)
    }
    return spawned
  }).catch(($, e, next) => next(e))

  // A turn ending in any loop is when an agent finishes or goes idle.
  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    try {
      if ((await canDraw($)) && ((await read($, crew)).roster.length > 0 || e.agentId !== undefined)) await refreshCrew($)
    } catch (err) {
      debug($, 'turn.complete observe', err)
    }
    return done
  }).catch(($, e, next) => next(e))
}
