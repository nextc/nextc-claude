// Pure model of the board pane (/nextc-board): where the project stands, from the files it already
// keeps (docs/tasks.md, docs/buildlog.md, the review ledger, the changelog). The hooks module
// reads the files and draws the blocks; nothing here touches the engine.
import type { ProjectFacts } from '../../types'
import { clean, truncate } from '../kit/base'
import { LIST_MAX, type TaskBoard } from './tasks'

export type Tone = 'plain' | 'dim' | 'warn' | 'strong'
export type Line = { text: string; tone: Tone }
export type Block = { key: string; title: string; lines: Line[]; isWide: boolean }
export type Tab = 'overview' | 'tasks' | 'quality'
export const TABS: readonly Tab[] = ['overview', 'tasks', 'quality']

export type BuildMark = { label: string; status: string; date: string }

// EXTERNAL: the buildlog entry the build skills write: `## Build #52 — 1.4.0+52 (date)` and
// a `- **Status:** …` line. Newest first.
export function parseBuildHistory(markdown: string, max = 8): BuildMark[] {
  const out: BuildMark[] = []
  let open: BuildMark | null = null
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim()
    const head = /^## Build #(\S+)\s+[—–-]\s+(\S+)\s+\((.+)\)\s*$/.exec(line)
    if (head !== null) {
      if (out.length >= max) break
      open = { label: clean(head[2], 30) ?? '?', status: 'unknown', date: clean(head[3], 30) ?? '' }
      out.push(open)
      continue
    }
    const status = /^- \*\*Status:\*\*\s*(.+)$/i.exec(line)
    if (status !== null && open !== null) open.status = (clean(status[1], 30) ?? 'unknown').toLowerCase()
  }
  return out
}

const isInProgress = (status: string): boolean => /progress|running/.test(status)

export const buildMark = (status: string): string => (/^(success|finished|ok|done)/.test(status) ? '✓' : /fail|error/.test(status) ? '✗' : isInProgress(status) ? '…' : '·')

export type LedgerEntry = { date: string; verdict: string; title: string }

// EXTERNAL: docs/qc/critical-reviews.md, written after each critical-reviewer pass as
// `## 2026-11-17 — FIX FIRST — what was reviewed` (the practices rule and the agent define it).
export function parseLedger(markdown: string, max = 8): LedgerEntry[] {
  const out: LedgerEntry[] = []
  for (const raw of markdown.split(/\r?\n/)) {
    const m = /^##\s+(\d{4}-\d{2}-\d{2})\s+[—–-]\s+(SAFE TO SHIP|FIX FIRST|NEEDS A DECISION)\s*(?:[—–-]\s*(.*))?$/i.exec(raw.trim())
    if (m === null) continue
    out.push({ date: m[1]!, verdict: m[2]!.toUpperCase(), title: clean(m[3], 80) ?? '' })
  }
  // The file is appended to, so the newest entry is last.
  return out.reverse().slice(0, max)
}

export function versionOf(files: { pubspec?: string | null; packageJson?: string | null; unitySettings?: string | null }): string | null {
  const pub = /^version:\s*([^\s#]+)/m.exec(files.pubspec ?? '')
  if (pub !== null) return clean(pub[1], 30)
  const unity = /^\s*bundleVersion:\s*(\S+)/m.exec(files.unitySettings ?? '')
  if (unity !== null) return clean(unity[1], 30)
  try {
    const v = (JSON.parse(files.packageJson ?? 'null') as { version?: unknown } | null)?.version
    return typeof v === 'string' ? clean(v, 30) : null
  } catch {
    // Not JSON: no version to show.
    return null
  }
}

// `.git/HEAD` reads `ref: refs/heads/<branch>`, or a bare commit id when detached.
export function branchOf(head: string | null): string | null {
  if (head === null) return null
  const ref = /^ref:\s*refs\/heads\/(.+)$/.exec(head.trim())
  if (ref !== null) return clean(ref[1], 40)
  return /^[0-9a-f]{7,40}$/.test(head.trim()) ? `detached ${head.trim().slice(0, 7)}` : null
}

export const firstChangelogDate = (markdown: string | null): string | null => /^##\s+\[?(\d{4}-\d{2}-\d{2})/m.exec(markdown ?? '')?.[1] ?? null

export function bar(done: number, total: number, width: number): string {
  const w = Math.max(4, width)
  const filled = total <= 0 ? 0 : Math.max(done > 0 ? 1 : 0, Math.min(w, Math.round((done / total) * w)))
  return '█'.repeat(filled) + '░'.repeat(w - filled)
}

const pct = (done: number, total: number) => (total <= 0 ? 0 : Math.round((done / total) * 100))

function ago(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000))
  if (m < 60) return `${m}m ago`
  if (m < 48 * 60) return `${Math.floor(m / 60)}h ago`
  return `${Math.floor(m / 1440)}d ago`
}

export type Stage = { name: string; state: 'done' | 'live' | 'none' }

// Where the project is on the idea → store path, from what exists on disk alone: explore is done
// once its proposal or state file exists, kickoff once its architecture or state file does, tasks are
// under way until all are done, a build is under way while its newest buildlog entry says so.
export function stageTrack(facts: ProjectFacts): Stage[] {
  const build: Stage['state'] = facts.builds.length === 0 ? 'none' : isInProgress(facts.builds[0]!.status) ? 'live' : 'done'
  return [
    { name: 'explore', state: facts.hasExplore ? 'done' : 'none' },
    { name: 'kickoff', state: facts.hasKickoff ? 'done' : 'none' },
    { name: 'tasks', state: facts.tasks === null ? 'none' : facts.tasks.done >= facts.tasks.total ? 'done' : 'live' },
    { name: 'build', state: build },
    { name: 'aso', state: facts.hasAso ? 'done' : 'none' },
  ]
}

export function trackLine(stages: readonly Stage[]): string {
  return stages.map((s) => `${s.state === 'done' ? '●' : s.state === 'live' ? '◉' : '○'} ${s.name}`).join(' ─ ')
}

const L = (text: string, tone: Tone = 'plain'): Line => ({ text, tone })

function milestoneLines(board: TaskBoard, width: number, max: number): Line[] {
  // Unfinished milestones first, in file order: that is the work in front of you.
  const open = board.milestones.filter((ms) => ms.done < ms.total)
  const shown = [...open, ...board.milestones.filter((ms) => ms.done >= ms.total)].slice(0, max)
  const name = Math.min(18, Math.max(6, ...shown.map((ms) => ms.title.length)))
  const barWidth = Math.max(6, Math.min(16, width - name - 9))
  return shown.map((ms) => L(`${truncate(ms.title, name).padEnd(name)} ${bar(ms.done, ms.total, barWidth)} ${ms.done}/${ms.total}`, ms.done >= ms.total ? 'dim' : 'plain'))
}

function tasksBlock(facts: ProjectFacts, width: number, isFull: boolean): Block {
  const board = facts.tasks
  if (board === null) return { key: 'tasks', title: 'tasks', isWide: false, lines: [L('No docs/tasks.md with checkbox tasks in this project.', 'dim')] }
  const limit = isFull ? LIST_MAX : 2
  const lines: Line[] = [L(`${bar(board.done, board.total, Math.max(8, Math.min(28, width - 14)))} ${board.done}/${board.total}  ${pct(board.done, board.total)}%`, 'strong')]
  lines.push(...milestoneLines(board, width, isFull ? 12 : 3))
  for (const t of board.doing.slice(0, limit)) lines.push(L(truncate(`▸ doing    ${t}`, width)))
  for (const t of board.blocked.slice(0, limit)) lines.push(L(truncate(`! blocked  ${t}`, width), 'warn'))
  for (const t of board.next.slice(0, limit)) lines.push(L(truncate(`  next     ${t}`, width), 'dim'))
  const hidden = board.doing.length + board.blocked.length + board.next.length - Math.min(limit, board.doing.length) - Math.min(limit, board.blocked.length) - Math.min(limit, board.next.length)
  if (!isFull && hidden > 0) lines.push(L(`+${hidden} more · tab 2`, 'dim'))
  return { key: 'tasks', title: 'tasks', isWide: isFull, lines }
}

function buildBlock(facts: ProjectFacts, width: number): Block {
  if (facts.builds.length === 0) return { key: 'build', title: 'build', isWide: false, lines: [L('No build recorded in docs/buildlog.md.', 'dim')] }
  const last = facts.builds[0]!
  const isBad = /fail|error/.test(last.status)
  const lines: Line[] = [L(truncate(`${last.label}  ${last.status}`, width), isBad ? 'warn' : 'strong')]
  // Oldest on the left, so the row reads as a timeline ending at the newest build.
  lines.push(L(`${[...facts.builds].reverse().map((b) => buildMark(b.status)).join(' ')}   last ${facts.builds.length}`, 'dim'))
  if (last.date !== '') lines.push(L(truncate(last.date, width), 'dim'))
  return { key: 'build', title: 'build', isWide: false, lines }
}

function qualityBlock(facts: ProjectFacts, width: number, isFull: boolean, now: number): Block {
  const lines: Line[] = []
  if (facts.ledger.length === 0) lines.push(L('no review recorded in docs/qc/critical-reviews.md', 'dim'))
  for (const e of facts.ledger.slice(0, isFull ? 8 : 1)) {
    lines.push(L(truncate(`${isFull ? '' : 'last review  '}${e.date}  ${e.verdict}${e.title === '' ? '' : `  ${e.title}`}`, width), e.verdict === 'FIX FIRST' ? 'warn' : 'plain'))
  }
  if (isFull) {
    lines.push(L(facts.changelogDate === null ? 'no dated entry in CHANGELOG.md' : `changelog  last entry ${facts.changelogDate}`, 'dim'))
    if (facts.tasksMtimeMs !== null) lines.push(L(`tasks      updated ${ago(now - facts.tasksMtimeMs)}`, 'dim'))
  }
  return { key: 'quality', title: 'quality', isWide: isFull, lines }
}

export function headerLines(facts: ProjectFacts, width: number): Line[] {
  const meta = [facts.version, facts.branch].filter((x): x is string => x !== null).join(' · ')
  return [
    L(truncate(`${facts.name}${meta === '' ? '' : `  ${meta}`}`, width), 'strong'),
    L(truncate(trackLine(stageTrack(facts)), width), 'dim'),
  ]
}

// MAGIC: from 96 columns two blocks fit side by side with their borders; below that one column.
export const TWO_COLUMNS_FROM = 96

export function boardBlocks(facts: ProjectFacts, tab: Tab, width: number, now: number): Block[] {
  const isTwo = width >= TWO_COLUMNS_FROM
  // A block's lines sit inside a border and a space of padding on each side.
  const half = Math.max(16, (isTwo ? Math.floor((width - 1) / 2) : width) - 4)
  const full = Math.max(16, width - 4)
  // Every line is cut to its block here, so a fixed sentence can never run past a narrow pane.
  const fit = (b: Block, w: number): Block => ({ ...b, lines: b.lines.map((l) => ({ ...l, text: truncate(l.text, w) })) })
  if (tab === 'tasks') return [fit(tasksBlock(facts, full, true), full)]
  if (tab === 'quality') return [fit(qualityBlock(facts, full, true, now), full)]
  return [fit(tasksBlock(facts, half, false), half), fit(buildBlock(facts, half), half), fit(qualityBlock(facts, half, false, now), half)]
}

export function summaryLine(facts: ProjectFacts): string {
  const parts = [
    facts.name,
    ...(facts.tasks === null ? [] : [`tasks ${facts.tasks.done}/${facts.tasks.total}`]),
    ...(facts.builds.length === 0 ? [] : [`build ${facts.builds[0]!.label} ${buildMark(facts.builds[0]!.status)}`]),
  ]
  return parts.join(' · ')
}

export function boardReport(facts: ProjectFacts, now: number): string {
  const out: string[] = headerLines(facts, 110).map((l) => l.text)
  for (const tab of TABS.filter((t) => t !== 'overview')) {
    for (const b of boardBlocks(facts, tab, 110, now)) out.push(`${b.title}:`, ...b.lines.map((l) => `  ${l.text}`))
  }
  const build = boardBlocks(facts, 'overview', 110, now).find((b) => b.key === 'build')
  if (build !== undefined) out.push('build:', ...build.lines.map((l) => `  ${l.text}`))
  return out.join('\n')
}

// The first task worth picking up: one in progress, else the next todo.
export const nextTask = (facts: ProjectFacts): string | null => facts.tasks?.doing[0] ?? facts.tasks?.next[0] ?? null

export const emptyFacts = (name = ''): ProjectFacts => ({
  name, version: null, branch: null, tasks: null, tasksMtimeMs: null, builds: [], ledger: [], changelogDate: null, hasExplore: false, hasKickoff: false, hasAso: false, scannedAtMs: null,
})
