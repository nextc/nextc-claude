// The $.state contract of nextc-agents.

/** One agent the roster names, as the agents pane shows it. */
export type CrewAgent = {
  id: string
  /** What SendMessage addresses it by; a teammate's name in its team. */
  name: string | null
  team: string | null
  type: string
  description: string
  status: string
  parentId: string | null
}

/** What one loop has done, from its own tool calls. */
export type CrewActivity = { startedAtMs: number | null; tools: number; last: string | null; lastAtMs: number | null }

export type CrewTask = { id: string; subject: string; status: 'pending' | 'in_progress' | 'completed'; owner: string | null }

/** The agents pane's value: roster, per-loop activity, the shared task list and each loop's todos. */
export type Crew = {
  roster: CrewAgent[]
  activity: Record<string, CrewActivity>
  tasks: CrewTask[]
  todos: Record<string, { done: number; total: number; active: string | null }>
  /** Agents spawned this conversation; the engine drops a finished one from the roster, this keeps the count. */
  started: number
  isOpen: boolean
  isCollapsed: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'nextc-agents': {
      crew: Shaped<Crew>
    }
  }
}
