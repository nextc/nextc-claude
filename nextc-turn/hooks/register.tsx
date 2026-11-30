// nextc-turn: under each answer, what the turn used (skills and subagents), whether the code was
// checked after the last edit, and an offer to save a correction as a lesson. Display only: it
// draws no band row, denies or rewrites nothing, and sends nothing; /nextc-lesson only fills the
// prompt box.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { logDebug } from './kit/base'
import { isEditTool, isProse, projectPath } from './kit/edits'
import { fillPrompt, findCommand, type Prepared } from './kit/prompt'
import { LESSON_LINE, LESSON_TURNS, NO_LESSON, correctionOf, lessonPrompt } from './lib/lesson'
import { SHELL_EDIT_NAME, checksOf, emptyProof, extraChecks, isShellEdit, noteCheck, noteCodeEdit, noteUnseen, proofLine, settleProof } from './lib/proof'
import { addAgent, addSkill, emptyUsed, usedLine } from './lib/used'

type $ = EngineInterface

const COMMAND = 'nextc-lesson'

// Change a tag when the value's fields change: it declines what an earlier version stored.
const used = atom({ plugin: 'nextc-turn', key: 'used' } as const, emptyUsed(), { shape: 'used-1' })
const proof = atom({ plugin: 'nextc-turn', key: 'proof' } as const, emptyProof(), { shape: 'proof-1' })
const noLesson = { text: null, turnsLeft: 0, isAnnounced: false }
const lesson = atom({ plugin: 'nextc-turn', key: 'lesson' } as const, noLesson, { shape: 'lesson-1' })

let isUsedLineOn = true
let isProofOn = true
let isLessonOn = true
let extraCheck: RegExp | null = null

function debug($: $, where: string, err: unknown) {
  logDebug($, 'nextc-turn', where, err)
}

// The correction the person just made, as a request to record it where it loads next time.
async function prepareLesson($: $): Promise<Prepared> {
  const l = await read($, lesson)
  if (l.text === null) return { isFilled: false, text: NO_LESSON }
  const names = (await $.command.list()).map((c) => c.name)
  const filled = await fillPrompt($, lessonPrompt(l.text, findCommand(names, 'learn-eval')), 'The lesson request is in the prompt box. Edit it or press Enter; nothing is sent until you do.')
  if (filled.isFilled) await update($, lesson, () => noLesson)
  return filled
}

async function lessonCommand($: $, args: string): Promise<string> {
  if (args.trim() === 'off') {
    await update($, lesson, () => noLesson)
    return 'The lesson offer is dismissed.'
  }
  return (await prepareLesson($)).text
}

// ASSUMPTION: a tool.call event carries the tool's input fields flat (command, run_in_background,
// file_path), as this build's tool types declare.
async function noteEdit($: $, input: Record<string, unknown>) {
  const path = input.file_path ?? input.notebook_path
  if (typeof path !== 'string') return
  const name = projectPath(path, await $.session.cwd())
  if (!isProse(name)) await update($, proof, (p) => ({ ...noteCodeEdit(p ?? emptyProof(), name), isTouched: true }))
}

async function noteBash($: $, input: Record<string, unknown>, isOk: boolean) {
  // A shell command that rewrites files is an edit the edit tools never see.
  if (isOk && isShellEdit(input.command)) await update($, proof, (p) => ({ ...noteCodeEdit(p ?? emptyProof(), SHELL_EDIT_NAME), isTouched: true }))
  const now = await $.clock.now()
  for (const check of checksOf(input.command, extraCheck)) {
    // A passing result is believed only when the command's own exit status is the check's:
    // not piped or chained past it, and not started in the background. A failure is always
    // believed. ASSUMPTION: a command that exits non-zero comes back as an error result
    // (seen in a real session on Claude Code 2.1.325).
    const isSeen = check.isTrusted && input.run_in_background !== true
    await update($, proof, (p) => ({ ...(isOk && !isSeen ? noteUnseen(p ?? emptyProof(), check.label) : noteCheck(p ?? emptyProof(), check.label, isOk, now)), isTouched: true }))
  }
}

// The lines under an answer: the proof the mod saw this turn, then what the turn used, then the lesson offer.
async function turnNotes($: $, isAnswer: boolean): Promise<string[]> {
  const notes: string[] = []
  const shownProof = await read($, proof)
  // An interrupted or failed turn keeps its changes for the next one.
  await update($, proof, (p) => settleProof(p ?? emptyProof()))
  const proved = isProofOn && shownProof.isTouched === true ? proofLine(shownProof) : null
  if (proved !== null) notes.push(proved)
  if (isUsedLineOn) {
    const u = await read($, used)
    await update($, used, () => emptyUsed())
    const line = usedLine(u)
    if (line !== null) notes.push(line)
  }
  const l = await read($, lesson)
  if (l.text !== null) {
    if (isAnswer && !l.isAnnounced) notes.push(LESSON_LINE)
    await update($, lesson, (cur) => (cur === undefined || cur.text === null || cur.turnsLeft <= 1 ? noLesson : { ...cur, turnsLeft: cur.turnsLeft - 1, isAnnounced: cur.isAnnounced || isAnswer }))
  }
  return notes
}

export const register: Register = (on, options) => {
  isUsedLineOn = options.used_line !== false
  isProofOn = options.proof_line !== false
  isLessonOn = options.lesson_offer !== false
  extraCheck = extraChecks(options.verify_commands)

  on('session.start', async ($, e, next) => {
    try {
      await $.command.register({
        name: 'nextc-lesson',
        description: 'Put a request to save your last correction as a lesson in the prompt box: /nextc-lesson [off]',
        argumentHint: '[off]',
        immediate: true,
      })
    } catch (err) {
      // A name another plugin already holds: the lines under the answer still work.
      debug($, 'command.register', err)
    }
    return next(e)
  })

  on('session.end', async ($, e, next) => {
    // /clear and a resume start another conversation: its counts start from zero.
    if (e.reason === 'clear' || e.reason === 'resume') {
      try {
        await update($, used, () => emptyUsed())
        await update($, proof, () => emptyProof())
        await update($, lesson, () => noLesson)
      } catch (err) {
        debug($, 'session.end', err)
      }
    }
    return next(e)
  })

  // A prompt the person sends (typed here, or from a connected app) that reads like a correction.
  on('prompt.submit', ($, e, next) => {
    if (isLessonOn && (e.origin.kind === 'composer' || e.origin.kind === 'bridge')) {
      const correction = correctionOf(e.text)
      // Not awaited: the prompt does not wait for the note.
      if (correction !== null) void update($, lesson, () => ({ text: correction, turnsLeft: LESSON_TURNS, isAnnounced: false })).catch((err) => debug($, 'lesson', err))
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // Every loop's tool calls: skills used, edits and checks. Observed only: the call and its
  // result pass through unchanged.
  on('tool.call', async ($, e, next) => {
    const isWatched = e.tool === 'Skill' || e.tool === 'Bash' || isEditTool(e.tool)
    if (!isWatched || (!isUsedLineOn && !isProofOn)) return next(e)
    const ran = await next(e)
    try {
      const input = e as unknown as Record<string, unknown>
      const isOk = ran.deny === undefined && ran.isError !== true
      if (e.tool === 'Skill' && isOk && isUsedLineOn) await update($, used, (u) => addSkill(u ?? emptyUsed(), input.skill))
      if (isProofOn && e.tool === 'Bash' && ran.deny === undefined) await noteBash($, input, isOk)
      if (isProofOn && isEditTool(e.tool) && isOk) await noteEdit($, input)
    } catch (err) {
      debug($, 'tool.call observe', err)
    }
    return ran
  }).catch(($, e, next) => next(e))

  // The turn line: a resumed subagent (SendMessage) was counted when it first started.
  on('agent.spawn', async ($, e, next) => {
    const spawned = await next(e)
    if (isUsedLineOn && spawned.deny === undefined && e.resume === undefined) {
      try {
        await update($, used, (u) => addAgent(u ?? emptyUsed(), { type: e.subagentType, model: e.model, background: e.background }))
      } catch (err) {
        debug($, 'agent.spawn observe', err)
      }
    }
    return spawned
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId !== undefined) return done
    let notes: string[] = []
    try {
      notes = await turnNotes($, e.reason === 'answer' && !e.isAborted)
    } catch (err) {
      debug($, 'turn.complete notes', err)
    }
    if (notes.length === 0) return done
    const hasOtherNote = done.text !== e.answer && done.text !== ''
    return { ...done, text: hasOtherNote ? `${done.text}\n${notes.join('\n')}` : notes.join('\n') }
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'nextc-lesson' }, async ($, e) => {
    try {
      return { text: await lessonCommand($, e.args) }
    } catch (err) {
      debug($, 'nextc-lesson', err)
      return { text: 'Could not put the lesson request in the prompt box. Try again, or run with --debug for details.' }
    }
  })

  // Slash-typed skills: the Skill tool never sees them, and skill.prompt is hidden from user
  // mods on managed logins, so a typed /name that hands the model a prompt is counted here.
  // The hook has no matcher on purpose: it watches every command and answers none.
  on('command.run', async ($, e, next) => {
    const ran = await next(e)
    if (!isUsedLineOn || e.command === COMMAND || ran.text !== undefined) return ran
    try {
      const info = (await $.command.list()).find((c) => c.name === e.command)
      if (info !== undefined && info.source !== 'builtin') await update($, used, (u) => addSkill(u ?? emptyUsed(), `/${e.command}`))
    } catch (err) {
      debug($, 'command.run observe', err)
    }
    return ran
  }).catch(($, e, next) => next(e))
}
