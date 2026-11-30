// The $.state contract of nextc-critical.

/** Critical files edited this session and the critical-reviewer pass that covers them. */
export type Review = {
  /** Project paths of critical files edited and not yet covered by a finished review. */
  pending: string[]
  /** Every file edited since the last finished review, critical or not. */
  unreviewed: string[]
  /** The check's one-line reason for the files it marked, or null. */
  why: string | null
  /** True once the follow-up (sent or filled) has gone out for the files now waiting; a new waiting file clears it. */
  isAsked: boolean
  /** True while the check after a turn is waiting for its answer. */
  isChecking: boolean
  /** What the running review covers: the pending list as it stood when the reviewer started. */
  covering: string[]
  reviewerId: string | null
  /** The model the reviewer was resolved to (Fable, or its Opus fallback). */
  model: string | null
  state: 'none' | 'running' | 'done'
  reviewed: number
}

declare module 'claude-code' {
  interface PluginState {
    'nextc-critical': {
      review: Shaped<Review>
      turnWork: Shaped<{ path: string; snippet: string }[]>
    }
  }
}
