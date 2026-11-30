// The $.state contract of nextc-board.

/** What the board pane shows, read from the project's own files. */
export type ProjectFacts = {
  name: string
  version: string | null
  branch: string | null
  tasks: { done: number; total: number; milestones: { title: string; done: number; total: number }[]; doing: string[]; blocked: string[]; next: string[] } | null
  tasksMtimeMs: number | null
  builds: { label: string; status: string; date: string }[]
  ledger: { date: string; verdict: string; title: string }[]
  changelogDate: string | null
  hasExplore: boolean
  hasKickoff: boolean
  hasAso: boolean
  scannedAtMs: number | null
}

declare module 'claude-code' {
  interface PluginState {
    'nextc-board': {
      facts: Shaped<ProjectFacts>
      ui: Shaped<{ isOpen: boolean; isCollapsed: boolean; tab: 'overview' | 'tasks' | 'quality' }>
    }
  }
}
