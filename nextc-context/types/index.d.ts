// The $.state contract of nextc-context.

/** What the session coach has measured, counted and announced this session. */
export type Coach = {
  /** The session these figures belong to; a different id resets them. */
  sessionId: string | null
  /** Input tokens of the last response, or null until one reported it. */
  tokens: number | null
  window: number | null
  percent: number | null
  /** The engine's cost estimate in US dollars, or null where no ledger exists. */
  costUsd: number | null
  rateLimits: { kind: string; percent: number }[]
  compactions: number
  /** The last token count seen, kept across a measure that had none (just compacted). */
  lastTokens: number | null
  /** True once a session.compact event reached this mod: token drops are then not counted. */
  hasCompactEvent: boolean
  /** A compaction was counted from the event since the last token reading. */
  isCountedSinceMeasure: boolean
  /** Threshold keys already crossed this session; only 'act' is kept, because the automatic handoff is written once on it. */
  crossed: string[]
}

/** The session coach's level: below the first threshold, past it, or near the limit. */
export type CoachLevel = 'normal' | 'heavy' | 'act'

/** The row's switches for this session: /nextc-ctx off hides it, /nextc-ctx on shows it even where the row option is off. */
export type ContextPrefs = { isHidden: boolean; isShown: boolean }

/** One turn-end reading kept for the chart and the last-turn change; the newest 12 are kept. */
export type Reading = { tokens: number; percent: number | null }

declare module 'claude-code' {
  interface PluginState {
    'nextc-context': {
      coach: Shaped<Coach>
      prefs: Shaped<ContextPrefs>
      readings: Shaped<Reading[]>
      handoff: Shaped<{ state: 'none' | 'done' | 'failed'; atTurn: number }>
      turns: Shaped<number>
    }
  }
}
