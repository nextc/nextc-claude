// Pure parsing of docs/tasks.md: the board's counts and lists, and the `#` typeahead's open tasks.
import { clean, truncate } from '../kit/base'

export type Milestone = { title: string; done: number; total: number }
export type TaskBoard = { done: number; total: number; milestones: Milestone[]; doing: string[]; blocked: string[]; next: string[] }

// MAGIC: a board is a glance; the lists stop at a screenful and the counts stay exact.
export const LIST_MAX = 12

// EXTERNAL: docs/tasks.md as the doc-keeper agent writes it: `## ` or `### ` headings for
// milestones, `- [x]` done, `- [ ]` todo, `- [~]` in progress, `- [!]` blocked.
export function parseTaskBoard(markdown: string): TaskBoard | null {
  const board: TaskBoard = { done: 0, total: 0, milestones: [], doing: [], blocked: [], next: [] }
  let current: Milestone | null = null
  for (const untrimmed of markdown.split('\n')) {
    // MAGIC: no task line is longer than this; a longer one is cut before any pattern sees it.
    const raw = untrimmed.slice(0, 400).trimEnd()
    const head = /^#{2,3}\s+(\S.*)$/.exec(raw)
    if (head !== null) {
      current = { title: clean(head[1]!.replace(/[*_`#]/g, ''), 40) ?? 'milestone', done: 0, total: 0 }
      board.milestones.push(current)
      continue
    }
    const m = /^\s*[-*]\s+\[( |x|X|~|!)\]\s+(.+)$/.exec(raw)
    if (m === null) continue
    const text = clean(m[2]!.replace(/[*_`]/g, ''), 120)
    if (text === null) continue
    const mark = m[1]!.toLowerCase()
    board.total++
    if (current !== null) current.total++
    if (mark === 'x') {
      board.done++
      if (current !== null) current.done++
    } else if (mark === '~') board.doing.push(text)
    else if (mark === '!') board.blocked.push(text)
    else board.next.push(text)
  }
  if (board.total === 0) return null
  return {
    ...board,
    milestones: board.milestones.filter((ms) => ms.total > 0),
    doing: board.doing.slice(0, LIST_MAX),
    blocked: board.blocked.slice(0, LIST_MAX),
    next: board.next.slice(0, LIST_MAX),
  }
}

export type TaskLine = { text: string; mark: 'todo' | 'doing' | 'blocked' }

// EXTERNAL: docs/tasks.md as the doc-keeper agent writes it: `- [ ]` todo, `- [~]` in progress, `- [!]` blocked.
export function parseTasks(markdown: string, max = 300): TaskLine[] {
  const out: TaskLine[] = []
  for (const line of markdown.split('\n')) {
    const m = /^\s*[-*]\s+\[( |~|!)\]\s+(.+)$/.exec(line)
    if (m === null) continue
    const text = clean(m[2]!.replace(/[*_`]/g, ''), 160)
    if (text === null) continue
    out.push({ text, mark: m[1] === '~' ? 'doing' : m[1] === '!' ? 'blocked' : 'todo' })
    if (out.length >= max) break
  }
  return out
}

// MAGIC: a typeahead longer than this pushes the prompt off a small terminal.
const SUGGEST_MAX = 8

export function taskSuggestions(tasks: readonly TaskLine[], token: string): { text: string; label: string; description: string }[] {
  const query = token.replace(/^#(task)?:?/i, '').toLowerCase()
  const order = { doing: 0, todo: 1, blocked: 2 }
  return tasks
    .filter((t) => query === '' || t.text.toLowerCase().includes(query))
    .sort((a, b) => order[a.mark] - order[b.mark])
    .slice(0, SUGGEST_MAX)
    .map((t) => ({ text: t.text, label: truncate(t.text, 70), description: t.mark === 'doing' ? 'in progress · docs/tasks.md' : t.mark === 'blocked' ? 'blocked · docs/tasks.md' : 'docs/tasks.md' }))
}
