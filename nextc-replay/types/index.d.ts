// The $.state contract of nextc-replay.

export type ReplayLine = { op: '+' | '-' | ' ' | '~'; t: string }

/** One recorded edit: the lines it can draw (at most 12) plus the counts of the whole diff. */
export type ReplayStep = {
  tool: string
  file: string
  note: string
  add: number
  del: number
  total: number
  lines: ReplayLine[]
}

export type Replay = {
  /** Edits of the turn that is running. */
  pending: ReplayStep[]
  /** Edits of the last finished main-loop turn, at most 200. */
  steps: ReplayStep[]
  index: number
  isOpen: boolean
  inBand: boolean
  isHintOn: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'nextc-replay': { replay: Shaped<Replay> }
  }
}
