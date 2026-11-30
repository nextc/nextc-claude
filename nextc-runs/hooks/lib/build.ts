// Pure logic for the card under a build command: which commands count as a build, when each
// one started and ended, and the one line that says what the buildlog and the clock know.
import type { BuildCall, RunSource } from '../../types'
import { fmtSpan } from './format'

// EXTERNAL: the commands /flutter-build and /unity-build run (and their hand-typed forms). A
// read-only look at a build (flutter build --help, fastlane lanes) is not a build. The tool
// must stand where a command starts (line start, or after ; & | or a parenthesis), so a search
// for the word "fastlane" is not taken for a build.
const BUILD_COMMAND = /(^|[;&|(\n])[ \t]*(\w+=\S+[ \t]+)*((fvm|time|env|xcrun|bundle[ \t]+exec)[ \t]+)*(fastlane[ \t]+(?!lanes|actions|action\b|env|--)[\w:]+|flutter[ \t]+build[ \t]+(apk|appbundle|aab|ipa|ios|web|macos)\b(?!-)|(\.\/)?gradlew\b[^;&|\n]*\b:?\w*(assemble|bundle)\w*|xcodebuild[ \t]+(?!-version|-list|-showsdks)|\S*Unity\S*[ \t]+[^;&|\n]*-batchmode)/

export function isBuildCommand(command: unknown): boolean {
  return typeof command === 'string' && command.length < 4000 && BUILD_COMMAND.test(command) && !/\s--help(\s|$)/.test(command)
}

// MAGIC: one row's start time is kept for the newest few build commands only.
export const BUILD_CALLS_MAX = 20

export function noteBuildStart(calls: Record<string, BuildCall>, id: string, now: number, isBackground = false): Record<string, BuildCall> {
  const next = { ...calls, [id]: { startedAtMs: now, endedAtMs: null, isBackground } }
  const ids = Object.keys(next)
  if (ids.length <= BUILD_CALLS_MAX) return next
  const keep = ids.sort((a, b) => next[b]!.startedAtMs - next[a]!.startedAtMs).slice(0, BUILD_CALLS_MAX)
  return Object.fromEntries(keep.map((k) => [k, next[k]!]))
}

export function noteBuildEnd(calls: Record<string, BuildCall>, id: string, now: number): Record<string, BuildCall> {
  const cur = calls[id]
  // A background command's tool call returns at launch; that is not when the build ends.
  return cur === undefined || cur.endedAtMs !== null || cur.isBackground ? calls : { ...calls, [id]: { ...cur, endedAtMs: now } }
}

// The buildlog entry belongs to this command only when it is still open (the build skills
// write "in progress" before they start the command) or was written after the command began.
// An older finished entry is the previous build.
export function runForCall(run: RunSource | null, call: BuildCall): RunSource | null {
  if (run === null) return null
  if (run.state === 'running' || run.state === 'stale') return run
  return run.updatedAtMs !== null && run.updatedAtMs >= call.startedAtMs ? run : null
}

export type BuildCard = { text: string; isWarning: boolean }

// One line under the command's row: what the buildlog says about the build, and how long the
// command has run. `run` is the project's build source when the scan found one.
export function buildCard(opts: { call: BuildCall | undefined; run: RunSource | null; now: number; isRunning: boolean; isErrored: boolean; isInterrupted: boolean }): BuildCard {
  const { call, run, now, isRunning, isErrored, isInterrupted } = opts
  const took = call === undefined ? null : fmtSpan((call.endedAtMs ?? now) - call.startedAtMs)
  const what = run === null ? 'build' : run.title
  if (call?.isBackground === true && !isErrored && !isInterrupted) {
    // The row is done as soon as the command is launched, so only the buildlog can say more.
    if (run !== null && (run.state === 'finished' || run.state === 'failed')) return { text: `${what} · ${run.state}`, isWarning: run.state === 'failed' }
    const step = run !== null && run.step !== null ? ` · ${run.step}` : ''
    return { text: `${what} · started in the background${step} · ${fmtSpan(now - call.startedAtMs)} ago`, isWarning: run?.state === 'stale' }
  }
  if (isRunning) {
    const step = run !== null && run.state === 'running' && run.step !== null ? ` · ${run.step}` : ''
    return { text: `${what}${step}${took === null ? '' : ` · running ${took}`}`, isWarning: run?.state === 'stale' }
  }
  if (isInterrupted) return { text: `${what} · interrupted${took === null ? '' : ` after ${took}`}`, isWarning: true }
  if (isErrored) return { text: `${what} · command failed${took === null ? '' : ` after ${took}`} · see the output above`, isWarning: true }
  const isOpen = run !== null && (run.state === 'running' || run.state === 'stale')
  const outcome = run === null || isOpen ? 'command finished' : run.state
  const note = isOpen ? ' · the buildlog still says in progress' : ''
  return { text: `${what} · ${outcome}${took === null ? '' : ` in ${took}`}${note}`, isWarning: run?.state === 'failed' }
}
