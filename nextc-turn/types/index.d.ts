// The $.state contract of nextc-turn.

export type Used = {
  skills: { name: string; count: number }[]
  agents: UsedAgent[]
}

export type UsedAgent = { type: string; model: string; background: boolean; count: number }

/** Code changed since the last passing check, and the checks run since the last edit. */
export type Proof = {
  changed: string[]
  checks: { label: string; isOk: boolean; atMs: number }[]
  /** Checks that ran in a way that hides their result (piped, chained, in the background). */
  unseen?: string[]
  /** An edit or a check happened in the turn that is running. */
  isTouched?: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'nextc-turn': {
      used: Shaped<Used>
      proof: Shaped<Proof>
      lesson: Shaped<{ text: string | null; turnsLeft: number; isAnnounced: boolean }>
    }
  }
}
