// nextc-context: one row above the prompt with the context window (a weather icon, percent,
// compactions, cost, the last turn's change, rate limits, a small history chart), two prepared
// actions (a focused /compact, a fresh start) and a handoff file written once at act now.
// It raises no threshold toast. The only things it does beyond observing: text put into an empty
// prompt box on a button press or command, and one model pass over the session's own
// transcript that writes .claude/handoff.md (option auto_handoff).
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { canDraw, logDebug } from './kit/base'
import { fillPrompt, findCommand, pressAction, type Prepared } from './kit/prompt'
import { fitRow, rowText, type FittedRow } from './kit/row'
import {
  AUTO_HANDOFF_MAX_TOKENS,
  HANDOFF_FILE,
  HANDOFF_FORK,
  HANDOFF_PLAIN,
  applyCompactEvent,
  applyMeasure,
  compactFocus,
  emptyCoach,
  isActCrossing,
  levelOf,
  markActCrossed,
  thresholdsOf,
  contextLevel,
  type Thresholds,
} from './lib/coach'
import { COMPACT_KEY, rowItems } from './lib/items'
import { pushReading } from './lib/weather'

type $ = EngineInterface

const COMMAND = 'nextc-ctx'
const HANDOFF_MARKER = '<!-- Written by nextc-context from the conversation, unverified. Read it before you resume from it. -->'
const PREV_FILE = HANDOFF_FILE.replace(/\.md$/, '.prev.md')
const CLAUDE_DIR = '.claude'
const USAGE = `/${COMMAND} [on | off | compact | handoff [write]]`
const FALLBACK = `Could not fill the prompt box. /${COMMAND} compact or /${COMMAND} handoff gives the text to type.`

// Change a tag when the value's fields change: it declines what an earlier version stored.
const coach = atom({ plugin: 'nextc-context', key: 'coach' } as const, emptyCoach(), { shape: 'coach-1' })
const prefs = atom({ plugin: 'nextc-context', key: 'prefs' } as const, { isHidden: false, isShown: false }, { shape: 'prefs-1' })
const readings = atom({ plugin: 'nextc-context', key: 'readings' } as const, [], { shape: 'readings-1' })
const handoff = atom({ plugin: 'nextc-context', key: 'handoff' } as const, { state: 'none', atTurn: 0 }, { shape: 'handoff-1' })
const turns = atom({ plugin: 'nextc-context', key: 'turns' } as const, 0, { shape: 'turns-1' })

// Module variables reset on a hot reload; register() sets them again.
let thresholds: Thresholds = thresholdsOf({})
let isRowConfigOn = true
let isAutoHandoffOn = true
// ORDER: set before the first await of a handoff write, so two triggers cannot both start one.
let isWritingHandoff = false

function debug($: $, where: string, err: unknown) {
  logDebug($, 'nextc-context', where, err)
}

const isRowOn = (p: { isHidden: boolean; isShown: boolean }) => (isRowConfigOn || p.isShown) && !p.isHidden

async function readIfExists($: $, path: string): Promise<string | null> {
  try {
    return (await $.fs.exists(path)) ? await $.fs.read(path) : null
  } catch (err) {
    debug($, `read ${path}`, err)
    return null
  }
}

// A reply is a handoff only in the form asked for; a refusal or a preamble is not written.
function handoffBody(text: string): string | null {
  const body = text.trim().replace(/^```[a-z]*\n/i, '').replace(/\n```$/, '').trim()
  return body.startsWith('# Handoff') && body.includes('## Next step') ? body : null
}

// SECURITY: a repo can ship .claude, handoff.md or handoff.prev.md as a symlink (to .git/config, a hook,
// a dotfile), and a write through it would overwrite a file outside the project. Nothing is written unless
// the folder and both files are not links and resolve under the project root's own .claude folder.
async function unsafeHandoffTarget($: $, root: string): Promise<string | null> {
  const rootReal = (await $.fs.stat(root, { resolve: true })).realPath
  if (rootReal === undefined) return 'the project folder could not be resolved'
  const base = rootReal.replace(/[\\/]+$/, '')
  const checks = [
    [CLAUDE_DIR, `${base}/${CLAUDE_DIR}`],
    [HANDOFF_FILE, `${base}/${HANDOFF_FILE}`],
    [PREV_FILE, `${base}/${PREV_FILE}`],
  ] as const
  for (const [rel, expected] of checks) {
    let stat
    try {
      stat = await $.fs.stat(`${root}/${rel}`, { resolve: true })
    } catch (err) {
      if (/ENOENT/.test(String(err))) continue
      return `${rel} could not be checked`
    }
    if (stat.isLink || stat.realPath !== expected) return `${rel} is a link or leads outside the project`
  }
  return null
}

// The handoff, written from the conversation itself without adding a turn to it: one pass
// over the session's own transcript (asked for no tools), saved where /session-handoff reads it.
// SECURITY: the file is model text built from a transcript that holds tool and file output,
// and a later session reads it. It starts with a note saying so, and the person is told to
// read it before resuming.
async function writeHandoff($: $): Promise<string> {
  if (isWritingHandoff) return 'A handoff is already being written.'
  isWritingHandoff = true
  try {
    // The project root, not the working directory: a shell cd or a subagent's folder must not move the file.
    const cwd = await $.session.root()
    if (cwd === null || cwd === '') return 'There is no project folder to write the handoff into.'
    const fail = async (text: string) => {
      await update($, handoff, () => ({ state: 'failed', atTurn: 0 }))
      if (await canDraw($)) $.ui.toast(text)
      return text
    }
    const reply = await $.model.fork({ prompt: HANDOFF_FORK })
    if (!reply.isAnswered) {
      debug($, 'handoff fork', reply.reason)
      return fail(`The handoff could not be written (the model gave no answer). /${COMMAND} handoff prepares it the usual way.`)
    }
    const body = handoffBody(reply.text)
    if (body === null) return fail(`The handoff was not written: the reply was not in the handoff form. /${COMMAND} handoff prepares it the usual way.`)
    const unsafe = await unsafeHandoffTarget($, cwd)
    if (unsafe !== null) {
      debug($, 'handoff target', unsafe)
      return fail(`The handoff was not written: ${unsafe}. /${COMMAND} handoff prepares it the usual way.`)
    }
    const path = `${cwd}/${HANDOFF_FILE}`
    // An earlier handoff may hold what this one does not (a pinned block, failed attempts): it is kept beside it.
    // This mod's own earlier write is not kept: a second write in a session would push the person's handoff out of .prev.md.
    const earlier = await readIfExists($, path)
    if (earlier !== null && !earlier.startsWith(HANDOFF_MARKER)) await $.fs.write(`${cwd}/${PREV_FILE}`, earlier)
    await $.fs.write(path, `${HANDOFF_MARKER}\n${body}\n`)
    const atTurn = await read($, turns)
    await update($, handoff, () => ({ state: 'done', atTurn }))
    const text = `Handoff written to ${HANDOFF_FILE}. Read it first; for a fresh start: /clear, then /session-handoff resume.`
    if (await canDraw($)) $.ui.toast(text)
    return text
  } catch (err) {
    await update($, handoff, () => ({ state: 'failed', atTurn: 0 })).catch((e) => debug($, 'handoff state', e))
    debug($, 'writeHandoff', err)
    return `The handoff could not be written. /${COMMAND} handoff prepares it the usual way.`
  } finally {
    isWritingHandoff = false
  }
}

// Called after each measurement: the first act-now crossing starts the handoff in the background.
async function checkCrossing($: $) {
  const c = await read($, coach)
  if (!isActCrossing(c, thresholds)) return
  // A crossing is recorded once; one passed while auto_handoff was off does not write a file later.
  await update($, coach, (cur) => markActCrossed(cur ?? c))
  if (isAutoHandoffOn && (c.tokens ?? c.lastTokens ?? 0) <= AUTO_HANDOFF_MAX_TOKENS) {
    // Not awaited: the handoff is written in the background while the person keeps working.
    void writeHandoff($).catch((err) => debug($, 'auto handoff', err))
  }
}

async function takeReading($: $) {
  const { context } = await $.session.usage()
  if (typeof context.tokens !== 'number') return
  const reading = { tokens: context.tokens, percent: typeof context.percent === 'number' ? context.percent : null }
  await update($, readings, (cur) => pushReading(cur ?? [], reading))
}

async function prepareCompact($: $): Promise<Prepared> {
  const names = (await $.command.list()).map((c) => c.name)
  // EXTERNAL: nextc-ecc ships the `strategic-compact` skill, which records what a compaction would lose.
  const skill = findCommand(names, 'strategic-compact')
  if (skill !== null) {
    return fillPrompt($, `/${skill}`, `/${skill} is in the prompt box: it records what a compaction would lose, then gives the /compact line. Press Enter to run it.`)
  }
  return fillPrompt($, compactFocus(), 'A /compact with focus instructions is in the prompt box. Edit it or press Enter; nothing is sent until you do.')
}

async function prepareHandoff($: $): Promise<Prepared> {
  const prep = await read($, handoff)
  if (prep.state === 'done') {
    // Work done since the file was written is not in it: it is written again before /clear is offered.
    if ((await read($, turns)) !== prep.atTurn) {
      if (await canDraw($)) $.ui.toast('Bringing the handoff up to date first…')
      await writeHandoff($)
      // ORDER: a second press during a write returns at once while the state still reads done from the old file; only a write that covers every turn so far offers /clear.
      const [after, now] = [await read($, handoff), await read($, turns)]
      if (after.state !== 'done' || after.atTurn !== now) {
        const text = isWritingHandoff
          ? `The handoff is still being written, so /clear was not offered. Press again once it is done.`
          : `The handoff could not be brought up to date, so /clear was not offered. /${COMMAND} handoff write tries again.`
        return { isFilled: false, text }
      }
    }
    return fillPrompt($, '/clear', `The handoff is written (${HANDOFF_FILE}). /clear is in the prompt box; after it, run /session-handoff resume.`)
  }
  const names = (await $.command.list()).map((c) => c.name)
  // EXTERNAL: nextc-ecc ships the `session-handoff` skill, which writes and resumes the handoff file.
  const skill = findCommand(names, 'session-handoff')
  if (skill !== null) return fillPrompt($, `/${skill} save`, `/${skill} save is in the prompt box. Press Enter to write the handoff, then /clear to start fresh.`)
  return fillPrompt($, HANDOFF_PLAIN, 'A handoff request is in the prompt box. Press Enter to send it, then /clear once the note is written.')
}

async function rowFor($: $, width: number): Promise<FittedRow> {
  return fitRow(rowItems(await read($, coach), await read($, readings), thresholds), width)
}

async function hasReading($: $): Promise<boolean> {
  const c = await read($, coach)
  // A fresh session reports a cost of 0 before any response; that alone would draw "ctx - · ~$0.00".
  return c.tokens !== null || c.lastTokens !== null || (c.costUsd !== null && c.costUsd > 0)
}

async function statusText($: $): Promise<string> {
  const c = await read($, coach)
  const p = await read($, prefs)
  const level = levelOf(c, thresholds)
  const t = thresholds
  const why = level === 'normal'
    ? 'below every threshold'
    : [
        ...(contextLevel(c, t) !== 'normal' ? [`context ${c.percent ?? '?'}%`] : []),
        ...(c.compactions >= t.actCompactions ? [`${c.compactions} compactions`] : []),
      ].join(' and ')
  const shown = !isRowOn(p) ? (p.isHidden ? `hidden for this session (/${COMMAND} on)` : 'off in /config (row)') : 'shown'
  const advice = level === 'normal'
    ? 'Nothing to do. The row turns to the warning colour once context passes the heavy threshold.'
    : c.compactions >= t.actCompactions
      ? `Summaries of summaries lose detail: /${COMMAND} handoff, then /clear, is cheaper than another compaction.`
      : level === 'act'
        ? `Compaction is close. /${COMMAND} compact prepares a /compact that keeps what matters; /${COMMAND} handoff prepares a fresh start.`
        : `Each turn re-reads the whole context. At a task boundary, /${COMMAND} compact prepares a focused /compact.`
  return [
    rowText(await rowFor($, 160)),
    `Level: ${level === 'act' ? 'act now' : level} (${why}). Heavy from ${t.heavyPercent}%${t.heavyTokens > 0 ? ` or ${t.heavyTokens.toLocaleString('en-US')} tokens` : ''}; act now from ${t.actPercent}% or ${t.actCompactions} compactions.`,
    `Row: ${shown}.`,
    advice,
  ].join('\n')
}

async function ctxCommand($: $, args: string): Promise<string> {
  const [sub = '', rest = ''] = args.trim().split(/\s+(.*)/s)
  const arg = rest.trim()
  if (sub === '') return statusText($)
  if (sub === 'on') {
    await update($, prefs, () => ({ isHidden: false, isShown: true }))
    return 'The context row is on for this session.'
  }
  if (sub === 'off') {
    await update($, prefs, () => ({ isHidden: true, isShown: false }))
    return `The context row is hidden for this session. /${COMMAND} on brings it back; the row option in /config turns it off for good.`
  }
  if (sub === 'compact') return (await prepareCompact($)).text
  if (sub === 'handoff') return arg === 'write' ? writeHandoff($) : (await prepareHandoff($)).text
  return `Usage: ${USAGE}`
}

export const register: Register = (on, options) => {
  isRowConfigOn = options.row !== false
  isAutoHandoffOn = options.auto_handoff !== false
  thresholds = thresholdsOf(options as Record<string, unknown>)

  on('session.start', async ($, e, next) => {
    try {
      await $.command.register({
        name: 'nextc-ctx',
        description: 'Context window: status, hide or show the row, prepare a /compact or a handoff',
        argumentHint: '[on | off | compact | handoff [write]]',
        immediate: true,
      })
    } catch (err) {
      // A name another plugin already holds: the command stays unreachable, the row still works.
      debug($, 'command.register', err)
    }
    // Nothing is read where no surface draws (`claude -p`, the SDK).
    if (e.surface !== null) {
      try {
        const u = await $.session.usage()
        const sessionId = await $.session.id()
        await update($, coach, (cur) => applyMeasure(cur ?? emptyCoach(), {
          sessionId, tokens: u.context.tokens, window: u.context.window, percent: u.context.percent, costUsd: u.cost?.usd, rateLimits: u.rateLimits,
        }))
      } catch (err) {
        debug($, 'session.start coach', err)
      }
    }
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const measured = await next(e)
    try {
      if (!(await canDraw($))) return measured
      const sessionId = await $.session.id()
      await update($, coach, (cur) => applyMeasure(cur ?? emptyCoach(), {
        sessionId, tokens: e.context.tokens, window: e.context.window, percent: e.context.percent, costUsd: e.cost?.usd, rateLimits: e.rateLimits,
      }))
      await checkCrossing($)
    } catch (err) {
      debug($, 'session.measure', err)
    }
    return measured
  })

  // Hidden from user-installed mods on Team/Enterprise logins; the token drop in
  // session.measure counts compactions there instead.
  on('session.compact', async ($, e, next) => {
    const compacted = await next(e)
    try {
      if (e.trigger !== 'precompute' && e.agentId === undefined && compacted.skip === undefined && (await canDraw($))) {
        await update($, coach, (cur) => applyCompactEvent(cur ?? emptyCoach(), compacted.tokensAfter))
      }
    } catch (err) {
      debug($, 'session.compact', err)
    }
    return compacted
  }).catch(($, e, next) => next(e))

  // One reading per main-loop turn end; a subagent's turn is not the session's context.
  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId !== undefined) return done
    try {
      if (await canDraw($)) {
        await update($, turns, (n) => (n ?? 0) + 1)
        await takeReading($)
      }
    } catch (err) {
      debug($, 'turn.complete', err)
    }
    return done
  })

  on('session.end', async ($, e, next) => {
    // /clear and a resume start another conversation: its counts start from zero.
    if (e.reason === 'clear' || e.reason === 'resume') {
      try {
        await update($, coach, () => emptyCoach())
        await update($, readings, () => [])
        await update($, turns, () => 0)
        await update($, handoff, () => ({ state: 'none', atTurn: 0 }))
      } catch (err) {
        debug($, 'session.end', err)
      }
    }
    return next(e)
  })

  on('command.run', { command: 'nextc-ctx' }, async ($, e) => {
    try {
      return { text: await ctxCommand($, e.args) }
    } catch (err) {
      debug($, COMMAND, err)
      return { text: `The context row hit a problem. Try again, or run with --debug for details.` }
    }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    if (!isRowOn(await read($, prefs)) || !(await hasReading($))) return next(e)
    const { Box, Text, Button } = $.ui.resolve(e)
    const row = await rowFor($, Math.max(20, e.props.bodyColumns))
    return (
      <Box flexDirection="row">
        {row.parts.map((part) => (
          <Text wrap="truncate-end" color={part.isWarning ? 'warning' : undefined} dimColor={!part.isWarning}>{part.text}</Text>
        ))}
        {row.buttons.length > 0 && <Text> </Text>}
        {row.buttons.map((b) => (
          <Button key={b.key} label={b.label} onPress={() => pressAction($, b.key === COMPACT_KEY ? () => prepareCompact($) : () => prepareHandoff($), 'nextc-context', FALLBACK)} />
        ))}
      </Box>
    )
  })
}
