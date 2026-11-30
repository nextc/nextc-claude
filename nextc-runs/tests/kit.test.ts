import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

// The kit's `$` calls are reached through the mod's real hooks: /nextc-runs scans the session
// folder and its git root (gitRootOf), and a build log at the root shows which folders were read.
const CWD = '/work/repo/packages/app'
const NOW = Date.parse('2026-11-16T10:00:00Z')
const BUILDLOG = [
  '# Build Log', '',
  '## Build #7 — 2.0.0+7 (2026-11-16 09:40)', '',
  '- **Platforms:** android',
  '- **Status:** in progress',
  '- **Built:** pending', '',
].join('\n')

type Tree = { dirs: string[]; files: Record<string, string> }

function fsOf(on: On, tree: Tree, stats: string[]) {
  mock.clock(on, { now: NOW })
  on('fs.stat', (_, e) => {
    stats.push(e.path)
    if (tree.dirs.includes(e.path)) return { value: { kind: 'dir', size: 0, mtimeMs: NOW, isLink: false } }
    const text = tree.files[e.path]
    if (text !== undefined) return { value: { kind: 'file', size: text.length, mtimeMs: NOW - 60_000, isLink: false } }
    throw new Error(`ENOENT ${e.path}`)
  })
  on('fs.read', (_, e) => {
    const text = tree.files[e.path]
    if (text === undefined) throw new Error(`ENOENT ${e.path}`)
    return { value: text }
  })
  on('fs.list', (_, e) => {
    throw new Error(`ENOENT ${e.path}`)
  })
  on('session.surfaces', () => ({ value: ['terminal'] as never }))
  on('session.cwd', () => ({ value: CWD }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.log', () => ({ value: undefined }))
}

const runs = async ($: Engine) =>
  (await $.command.run({ command: 'nextc-runs', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 80 } })).text ?? ''

test('gitRootOf finds the folder that holds .git, walking up from the session folder', async ($, on) => {
  fsOf(on, { dirs: ['/work/repo/.git'], files: { '/work/repo/docs/buildlog.md': BUILDLOG } }, [])
  await $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })
  expect(await runs($)).toContain('build android')
})

test('gitRootOf answers null with no .git within reach, and remembers the answer', async ($, on) => {
  const stats: string[] = []
  fsOf(on, { dirs: [], files: { '/work/repo/docs/buildlog.md': BUILDLOG } }, stats)
  await $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })
  expect(await runs($)).toContain('No project runs found')
  const gitStats = () => stats.filter((p) => p.endsWith('/.git')).length
  const first = gitStats()
  expect(first).toBeGreaterThan(0)
  expect(await runs($)).toContain('No project runs found')
  expect(gitStats()).toBe(first)
})
