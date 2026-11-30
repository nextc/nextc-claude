// Pure logic for the done notice: what counts as long, which runs have just ended, what the
// notice says and how it is delivered.
import type { RunSource } from '../../types'
import { fmtSpan } from './format'

// MAGIC: two "done" events a moment apart (the last agent, then the turn) give one notice.
export const DONE_GAP_MS = 4000

export type DoneNotice = { isToast: boolean; isSound: boolean }

export function doneNoticeOf(option: unknown): DoneNotice {
  if (option === 'toast') return { isToast: true, isSound: false }
  if (option === 'sound') return { isToast: false, isSound: true }
  if (option === 'off') return { isToast: false, isSound: false }
  return { isToast: true, isSound: true }
}


export function doneAfterMs(option: unknown): number {
  const n = typeof option === 'number' ? option : Number(option)
  // MAGIC: a minute is about where people look away; 10 s is the floor so a quick answer never chimes.
  if (!Number.isFinite(n) || n <= 0) return 60_000
  return Math.min(Math.max(n, 10), 3600) * 1000
}

export const turnDoneText = (durationMs: number): string => `Turn finished after ${fmtSpan(durationMs)}.`

export function runDoneText(run: RunSource): string {
  return `${run.title}: ${run.state}.`
}

// The runs that were under way at the last scan (running, or gone quiet) and have an outcome now.
export function endedRuns(activeBefore: readonly string[], runs: readonly RunSource[]): RunSource[] {
  return runs.filter((r) => activeBefore.includes(r.id) && (r.state === 'finished' || r.state === 'failed'))
}

export const activeRunIds = (runs: readonly RunSource[]): string[] => runs.filter((r) => r.state === 'running' || r.state === 'stale').map((r) => r.id)

export const agentsDoneText = 'All agents have finished.'

export const autopilotEndedText = (runId: string): string => `Autopilot ${runId} has ended.`
