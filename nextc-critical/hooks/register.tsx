// nextc-critical: after a turn that changed code, one small model call names the files with
// critical logic; files with no critical-reviewer pass show in a row, and one follow-up asks for
// the review. It never denies, rewrites or approves a call. It goes beyond observing in two
// optional ways: that model call (`check`) and one message (`followup`: fill, send or off).
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { canDraw, logDebug } from './kit/base'
import { isEditTool } from './kit/edits'
import { fillPrompt, pressAction, type Prepared } from './kit/prompt'
import { fitRow } from './kit/row'
import {
  CHECK_SYSTEM,
  addCritical,
  checkPrompt,
  codeChanges,
  criticalPattern,
  emptyReview,
  endReview,
  followupMode,
  followupText,
  isCriticalPath,
  isCriticalReviewer,
  noteChange,
  noteEdit,
  parseVerdict,
  reviewItems,
  reviewText,
  shouldAsk,
  snippetOf,
  startReview,
  type Change,
  type Followup,
} from './lib/review'

type $ = EngineInterface

// Change a tag when the value's fields change: it declines what an earlier version stored.
const review = atom({ plugin: 'nextc-critical', key: 'review' } as const, emptyReview(), { shape: 'review-2' })
const turnWork = atom({ plugin: 'nextc-critical', key: 'turnWork' } as const, [], { shape: 'turnWork-1' })

// Module variables reset on a hot reload; register() sets them again.
let isCheckOn = true
let followup: Followup = 'fill'
let checkModel = 'haiku'
let critical = criticalPattern(undefined)
// SECURITY: only a prompt the person sends grants one follow-up message, and sending it uses
// the grant up. The mod's own message, a background agent's report or a reload grants none,
// so the mod cannot keep a review-and-fix loop going by itself.
let canFollowUp = false

function debug($: $, where: string, err: unknown): void {
  logDebug($, 'nextc-critical', where, err)
}

// A press of the row's Review button: the request goes into an empty prompt box, whatever `followup` says.
async function prepareAsk($: $): Promise<Prepared> {
  const state = await read($, review)
  if (state.pending.length === 0) return { isFilled: false, text: 'No critical file is waiting for a review now.' }
  return fillPrompt($, followupText(state), '')
}

// The check after a turn: one small model call reads what the turn changed and says which
// files hold critical logic, judged by what the code does. A file whose path says "critical"
// counts whatever the model answers, so a reply cannot talk the check out of it. When files
// are left waiting, the mod asks for the review once per set of waiting files.
async function afterTurnCheck($: $, work: readonly Change[]) {
  // Nothing is checked or sent where nobody watches (claude -p, an autopilot run).
  if (!(await canDraw($))) return
  const code = codeChanges(work)
  if (isCheckOn && code.length > 0) {
    try {
      await update($, review, (r) => ({ ...(r ?? emptyReview()), isChecking: true }))
      // MAGIC: 400 tokens holds a dozen paths and one sentence; 30 s is far past a small model's reply.
      const reply = await $.model.complete({ model: checkModel, system: CHECK_SYSTEM, prompt: checkPrompt(code), maxTokens: 400, timeoutMs: 30_000 })
      if (reply.isAnswered) {
        const verdict = parseVerdict(reply.text, code.map((c) => c.path))
        if (verdict !== null && verdict.files.length > 0) await update($, review, (r) => addCritical(r ?? emptyReview(), verdict.files, verdict.why))
      } else debug($, 'critical check', reply.reason)
    } catch (err) {
      debug($, 'critical check', err)
    } finally {
      await update($, review, (r) => ({ ...(r ?? emptyReview()), isChecking: false })).catch((err) => debug($, 'critical check end', err))
    }
  }
  if (followup === 'off') return
  const state = await read($, review)
  if (!shouldAsk(state)) return
  const text = followupText(state)
  let isDelivered = false
  // SECURITY: one message per prompt of the person's.
  if (followup === 'send' && canFollowUp) {
    // ORDER: the grant is used up before the message leaves, so two checks cannot both send.
    canFollowUp = false
    try {
      const sent = await $.prompt.submit({ text })
      // A dropped prompt (another hook or the engine refused it) falls back to the prompt box.
      isDelivered = sent.drop === undefined
    } catch (err) {
      debug($, 'follow-up', err)
    }
  }
  if (!isDelivered) isDelivered = (await fillPrompt($, text, '')).isFilled
  if (isDelivered) await update($, review, (r) => ({ ...(r ?? emptyReview()), isAsked: true }))
}

export const register: Register = (on, options) => {
  isCheckOn = options.check !== false
  followup = followupMode(options.followup)
  critical = criticalPattern(options.paths)
  checkModel = typeof options.model === 'string' && options.model.trim() !== '' ? options.model.trim() : 'haiku'

  on('session.start', async ($, e, next) => {
    try {
      await $.command.register({
        name: 'nextc-critical',
        description: 'Critical-review state: the check, the files waiting for a critical-reviewer pass, the review',
        immediate: true,
      })
    } catch (err) {
      // A name another plugin already holds: the command stays unreachable, the check and the row still work.
      debug($, 'command.register', err)
    }
    return next(e)
  })

  on('session.end', async ($, e, next) => {
    // /clear and a resume start another conversation: its files and its grant start from nothing.
    if (e.reason === 'clear' || e.reason === 'resume') {
      canFollowUp = false
      try {
        await update($, review, () => emptyReview())
        await update($, turnWork, () => [])
      } catch (err) {
        debug($, 'session.end', err)
      }
    }
    return next(e)
  })

  on('command.run', { command: 'nextc-critical' }, async ($) => {
    try {
      const state = await read($, review)
      if (state.why !== null && state.pending.length > 0) $.ui.toast(`The check's reason: ${state.why}`)
      return { text: reviewText(state) }
    } catch (err) {
      debug($, 'command.run', err)
      return { text: 'The critical-review check hit a problem. Try again, or run with --debug for details.' }
    }
  })

  // A prompt the person sends (typed here, or from a connected app) allows one follow-up.
  on('prompt.submit', ($, e, next) => {
    if (e.origin.kind === 'composer' || e.origin.kind === 'bridge') canFollowUp = true
    return next(e)
  }).catch(($, e, next) => next(e))

  // Observed only: the call and its result pass through unchanged; the note is made after the call.
  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    if (!isEditTool(e.tool) || ran.deny !== undefined || ran.isError === true) return ran
    try {
      // ASSUMPTION: a tool.call event carries the tool's input fields flat (file_path,
      // notebook_path, new_string, content, edits), as this build's tool types declare.
      const input = e as unknown as Record<string, unknown>
      const path = input.file_path ?? input.notebook_path
      if (typeof path === 'string') {
        const cwd = await $.session.cwd()
        const isCritical = isCriticalPath(path, cwd, critical)
        await update($, review, (r) => noteEdit(r ?? emptyReview(), path, cwd, isCritical))
        await update($, turnWork, (w) => noteChange(w ?? [], path, snippetOf(input), cwd))
      }
    } catch (err) {
      debug($, 'tool.call', err)
    }
    return ran
  }).catch(($, e, next) => next(e))

  on('agent.spawn', async ($, e, next) => {
    const spawned = await next(e)
    try {
      // ORDER: the review is marked running before anything else is awaited, so a reviewer
      // that ends at once cannot report its end before its start is recorded.
      if (spawned.deny === undefined && spawned.agentId !== undefined && isCriticalReviewer(e.subagentType)) {
        const agentId = spawned.agentId
        await update($, review, (r) => startReview(r ?? emptyReview(), agentId, spawned.model))
      }
    } catch (err) {
      debug($, 'agent.spawn', err)
    }
    return spawned
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    try {
      if (e.agentId !== undefined) {
        const agentId = e.agentId
        const isAnswered = e.reason === 'answer' && !e.isAborted
        await update($, review, (r) => endReview(r ?? emptyReview(), agentId, isAnswered))
      } else if (e.reason === 'answer' && !e.isAborted) {
        // An interrupted or failed turn keeps its changes for the check after the next turn.
        const work = await read($, turnWork)
        await update($, turnWork, (w) => (w ?? []).filter((c) => !work.some((x) => x.path === c.path && x.snippet === c.snippet)))
        // Not awaited: the answer does not wait for the check.
        void afterTurnCheck($, work).catch((err) => debug($, 'afterTurnCheck', err))
      }
    } catch (err) {
      debug($, 'turn.complete', err)
    }
    return done
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const items = reviewItems(await read($, review))
    if (items.length === 0) return next(e)
    const { Box, Text, Button } = $.ui.resolve(e)
    const row = fitRow(items, Math.max(20, e.props.bodyColumns))
    return (
      <Box flexDirection="row">
        {row.parts.map((part) => (
          <Text wrap="truncate-end" color={part.isWarning ? 'warning' : undefined} dimColor={!part.isWarning}>{part.text}</Text>
        ))}
        {row.buttons.length > 0 && <Text> </Text>}
        {row.buttons.map((b) => (
          <Button key={b.key} label={b.label} onPress={() => pressAction($, () => prepareAsk($), 'nextc-critical', 'Could not prepare the review request. Try again.')} />
        ))}
      </Box>
    )
  })
}
