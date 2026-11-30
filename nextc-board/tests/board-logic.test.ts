import { expect, test } from 'claude-code/testing'

import {
  bar,
  boardBlocks,
  branchOf,
  buildMark,
  emptyFacts,
  firstChangelogDate,
  nextTask,
  parseBuildHistory,
  parseLedger,
  stageTrack,
  trackLine,
  versionOf,
} from '../hooks/lib/board'
import { parseTaskBoard, parseTasks, taskSuggestions } from '../hooks/lib/tasks'

const NOW = Date.parse('2026-11-17T10:00:00Z')
const TASKS = '# Tasks\n## M1 Setup\n- [x] Create project\n- [x] Add packages\n### M2 Auth\n- [x] Login **screen**\n- [~] Wire auth service\n- [ ] Password reset\n- [!] Apple sign-in\n## Notes\nplain text\n'

test('the task board counts by milestone and lists what is in progress, blocked and next', () => {
  const b = parseTaskBoard(TASKS)!
  expect([b.done, b.total]).toEqual([3, 6])
  expect(b.milestones).toEqual([{ title: 'M1 Setup', done: 2, total: 2 }, { title: 'M2 Auth', done: 1, total: 4 }])
  expect(b.doing).toEqual(['Wire auth service'])
  expect(b.blocked).toEqual(['Apple sign-in'])
  expect(b.next).toEqual(['Password reset'])
  expect(parseTaskBoard('# nothing here')).toBe(null)
  expect(nextTask({ ...emptyFacts('app'), tasks: b })).toBe('Wire auth service')
})

test('a hostile tasks file with a very long line is parsed in bounded time', () => {
  const board = parseTaskBoard(`## a${' '.repeat(200_000)}b\n- [ ] one\n`)
  expect(board!.total).toBe(1)
  expect(board!.milestones[0]!.title.length <= 40).toBe(true)
})

test('build history, ledger, version, branch and changelog date are read defensively', () => {
  const log = '# Build Log\n\n## Build #52 — 1.4.0+52 (2026-11-16 09:40)\n- **Status:** in progress\n\n## Build #51 — 1.4.0+51 (2026-11-15)\n- **Status:** success\n\n## Build #50 — 1.3.9+50 (2026-11-14)\n- **Status:** failed\n'
  expect(parseBuildHistory(log)).toEqual([
    { label: '1.4.0+52', status: 'in progress', date: '2026-11-16 09:40' },
    { label: '1.4.0+51', status: 'success', date: '2026-11-15' },
    { label: '1.3.9+50', status: 'failed', date: '2026-11-14' },
  ])
  expect(['in progress', 'success', 'failed', 'odd'].map(buildMark)).toEqual(['…', '✓', '✗', '·'])
  const ledger = '## 2026-11-10 — SAFE TO SHIP — token refresh\n## notes\n## 2026-11-16 - fix first - purchase grant\n## 2026-11-17 — NEEDS A DECISION\n'
  expect(parseLedger(ledger)).toEqual([
    { date: '2026-11-17', verdict: 'NEEDS A DECISION', title: '' },
    { date: '2026-11-16', verdict: 'FIX FIRST', title: 'purchase grant' },
    { date: '2026-11-10', verdict: 'SAFE TO SHIP', title: 'token refresh' },
  ])
  expect(versionOf({ pubspec: 'name: a\nversion: 1.4.0+52 # x\n' })).toBe('1.4.0+52')
  expect(versionOf({ packageJson: '{"version":"2.1.0"}' })).toBe('2.1.0')
  expect(versionOf({ unitySettings: '  bundleVersion: 0.9.1\n' })).toBe('0.9.1')
  expect(versionOf({ packageJson: 'not json' })).toBe(null)
  expect(branchOf('ref: refs/heads/feature/login\n')).toBe('feature/login')
  expect(branchOf('0123456789abcdef0123456789abcdef01234567')).toBe('detached 0123456')
  expect(branchOf(null)).toBe(null)
  expect(firstChangelogDate('# Changelog\n\n## 2026-11-15\n\n## 2026-11-01\n')).toBe('2026-11-15')
})

test('bars fill in proportion, never empty once something is done', () => {
  expect(bar(3, 6, 8)).toBe('████░░░░')
  expect(bar(0, 6, 8)).toBe('░░░░░░░░')
  expect(bar(1, 100, 8)).toBe('█░░░░░░░')
  expect(bar(6, 6, 8)).toBe('████████')
})

test('the track comes from files alone: proposal or state file, tasks, buildlog status, aso state', () => {
  const base = { ...emptyFacts('app'), tasks: parseTaskBoard(TASKS) }
  expect(trackLine(stageTrack(base))).toBe('○ explore ─ ○ kickoff ─ ◉ tasks ─ ○ build ─ ○ aso')
  const failed = { ...base, hasExplore: true, hasKickoff: true, hasAso: true, builds: [{ label: '1.4.0+52', status: 'failed', date: 'd' }] }
  expect(trackLine(stageTrack(failed))).toBe('● explore ─ ● kickoff ─ ◉ tasks ─ ● build ─ ● aso')
  const building = { ...base, builds: [{ label: '1.4.0+53', status: 'in progress', date: 'd' }] }
  expect(stageTrack(building)[3]).toEqual({ name: 'build', state: 'live' })
  const finished = { ...base, tasks: { ...base.tasks!, done: 6 } }
  expect(stageTrack(finished)[2]).toEqual({ name: 'tasks', state: 'done' })
})

test('the board has three tabs with no activity block; the quality tab carries the changelog and the tasks age', () => {
  const facts = { ...emptyFacts('app'), tasks: parseTaskBoard(TASKS), builds: [{ label: '1.4.0+52', status: 'failed', date: '2026-11-16' }], ledger: parseLedger('## 2026-11-16 — FIX FIRST — purchase grant\n'), changelogDate: '2026-11-15', tasksMtimeMs: NOW - 3_600_000 }
  const wide = boardBlocks(facts, 'overview', 120, NOW)
  expect(wide.map((b) => [b.key, b.isWide])).toEqual([['tasks', false], ['build', false], ['quality', false]])
  expect(wide[1]!.lines[0]).toEqual({ text: '1.4.0+52  failed', tone: 'warn' })
  expect(wide[2]!.lines[0]!.text.startsWith('last review  2026-11-16  FIX FIRST')).toBe(true)
  const narrow = boardBlocks(facts, 'overview', 40, NOW)
  for (const b of narrow) for (const l of b.lines) expect(l.text.length <= 36).toBe(true)
  const quality = boardBlocks(facts, 'quality', 120, NOW)[0]!.lines.map((l) => l.text)
  expect(quality).toContain('changelog  last entry 2026-11-15')
  expect(quality).toContain('tasks      updated 1h ago')
  expect(boardBlocks(facts, 'tasks', 120, NOW)[0]!.lines.some((l) => l.text.includes('Password reset'))).toBe(true)
})

test('open tasks are read from the checkbox lines; the typeahead lists at most eight, doing first', () => {
  const md = '# Tasks\n- [x] Set up project\n- [ ] Build **login** screen\n  - [~] Wire `auth` service\n- [!] Store upload\n* [ ] Add \u001b[31mpaywall\nplain line'
  const tasks = parseTasks(md)
  expect(tasks).toEqual([
    { text: 'Build login screen', mark: 'todo' },
    { text: 'Wire auth service', mark: 'doing' },
    { text: 'Store upload', mark: 'blocked' },
    { text: 'Add [31mpaywall', mark: 'todo' },
  ])
  expect(taskSuggestions(tasks, '#').map((s) => s.text)).toEqual(['Wire auth service', 'Build login screen', 'Add [31mpaywall', 'Store upload'])
  expect(taskSuggestions(tasks, '#login')).toEqual([{ text: 'Build login screen', label: 'Build login screen', description: 'docs/tasks.md' }])
  expect(taskSuggestions(tasks, '#task:auth')[0]!.description).toBe('in progress · docs/tasks.md')
  const many = parseTasks(Array.from({ length: 20 }, (_, i) => `- [ ] task ${i}`).join('\n'))
  expect(taskSuggestions(many, '#').length).toBe(8)
})
