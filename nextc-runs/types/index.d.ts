// The $.state contract of nextc-runs.

export type RunState = 'running' | 'stale' | 'stopping' | 'stopped' | 'finished' | 'not-started' | 'missing'

export type RunWarnings = {
  stale: boolean
  decider: boolean
  budget: boolean
  ledger: boolean
}

export type RunView = {
  runId: string
  state: RunState
  /** A plain sentence about what could not be read, or null. */
  note: string | null
  step: { id: string; goal: string } | null
  progress: { finished: number; total: number } | null
  worker: { type: string; model: string | null; minutes: number } | null
  decider: { used: number; cap: number } | null
  cost: { usd: number; budgetUsd: number | null; remainingUsd: number | null; basis: 'estimate' | 'billed' | 'mixed' } | null
  ledgerMinutes: number | null
  lastError: string | null
  /** When the launcher last wrote status.json, epoch ms. */
  updatedAtMs: number | null
  /** The final outcome once the run is no longer running, else null. */
  outcome: string | null
  warnings: RunWarnings
  /** When this view was read, epoch ms. */
  checkedAtMs: number
}

export type Watch = { runId: string; mode: 'pane' | 'band' }

export type SourceKind = 'build' | 'explore' | 'idea' | 'aso' | 'kickoff' | 'autopilot'

export type SourceState = 'running' | 'stale' | 'failed' | 'finished'

export type SourceFact = { label: string; value: string; isWarning: boolean }

/** One project run (a build, an explore, an ASO pipeline, a kickoff) as every view draws it. */
export type RunSource = {
  /** Stable for the run: kind plus the file it was read from. */
  id: string
  kind: SourceKind
  title: string
  state: SourceState
  progress: { done: number; total: number } | null
  step: string | null
  /** The newest write the run made, epoch ms. */
  updatedAtMs: number | null
  facts: SourceFact[]
  warnings: string[]
  /** The one segment the coach row shows for it, and its form for a narrow row. */
  segment: string
  short: string
}

/** The project runs the last scan found, and which one /nextc-runs watch shows in a pane. */
export type Projects = { runs: RunSource[]; scannedAtMs: number | null; watchId: string | null }

/** When one build command's tool call started and ended, for the card under its row. */
export type BuildCall = { startedAtMs: number; endedAtMs: number | null; isBackground?: boolean }

declare module 'claude-code' {
  interface PluginState {
    'nextc-runs': {
      watch: Shaped<Watch | null>
      view: Shaped<RunView | null>
      confirmStop: boolean
      alerted: Shaped<Record<string, string[]>>
      projects: Shaped<Projects>
      seen: Shaped<{ activeIds: string[]; isCollapsed: boolean }>
      buildCalls: Shaped<Record<string, BuildCall>>
      agentWork: Shaped<{ sinceMs: number | null }>
    }
  }
}
