import { describe, expect, test } from 'claude-code/testing'

import { fitRow, rowText } from '../hooks/kit/row'
import { runItems } from '../hooks/lib/items'
import {
  asoSource,
  buildSource,
  clean,
  exploreSource,
  kickoffSource,
  liveRuns,
  parseAsoState,
  parseBuildlog,
  parseEvidenceIndex,
  parseExploreState,
  parseKickoffState,
  pickRun,
} from '../hooks/lib/sources'

const NOW = Date.parse('2026-11-16T10:00:00Z')
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString()

const BUILDLOG = [
  '# Build Log', '',
  '## Build #52 — 1.4.0+52 (2026-11-16 09:40)', '',
  '- **Platforms:** android, ios',
  '- **Mode:** release',
  '- **Dart defines:** none',
  '- **iOS lane:** release_testflight',
  '- **Android artifact:** aab',
  '- **Status:** in progress',
  '- **Built:** android ok (12.3 MiB), ios ok (45.1 MiB)',
  '- **Uploaded:** no',
  '- **Distributed:** none', '',
  "### What's new", '', '- Faster sync', '',
  '## Build #51 — 1.3.9+51 (2026-11-10 12:00)', '',
  '- **Status:** success', '',
].join('\n')
const buildRun = buildSource(parseBuildlog(BUILDLOG)!, NOW - 600_000, [{ name: 'ios-release_testflight.log', mtimeMs: NOW - 180_000 }], NOW, '/p')

describe('build source', () => {
  test('the top entry is read; earlier ones are not', () => {
    const e = parseBuildlog(BUILDLOG)!
    expect(e).toMatchObject({ version: '1.4.0', build: '52', status: 'in progress', platforms: ['android', 'ios'], lane: 'release_testflight', uploaded: 'no' })
  })

  test('building, uploading?, quiet, stale', () => {
    const pending = parseBuildlog(BUILDLOG.replace('- **Built:** android ok (12.3 MiB), ios ok (45.1 MiB)', '- **Built:** pending'))!
    const fresh = buildSource(pending, NOW - 20_000, [{ name: 'android.log', mtimeMs: NOW - 10_000 }], NOW, '/p')
    expect(fresh.state).toBe('running')
    expect(fresh.segment).toBe('build android,ios · building · 1.4.0+52')
    expect(buildRun.segment).toBe('build android,ios · uploading? quiet 3m · 1.4.0+52')
    const stale = buildSource(pending, NOW - 3_600_000, [{ name: 'android.log', mtimeMs: NOW - 25 * 60_000 }], NOW, '/p')
    expect(stale.state).toBe('stale')
    expect(stale.short).toBe('build building quiet 25m')
  })

  test('the outcome comes from the recorded fields', () => {
    const done = buildSource(parseBuildlog(BUILDLOG.replace('in progress', 'success').replace('**Uploaded:** no', '**Uploaded:** yes (App Store Connect)'))!, NOW - 1000, [], NOW, '/p')
    expect(done.state).toBe('finished')
    expect(done.segment).toBe('build 1.4.0+52 · success')
    expect(done.facts.find((f) => f.label === 'uploaded')?.value).toBe('yes (App Store Connect)')
    const partial = buildSource(parseBuildlog(BUILDLOG.replace('in progress', 'partial'))!, NOW - 1000, [], NOW, '/p')
    expect(partial.state).toBe('failed')
  })

  test('a file with no build entry is no run', () => {
    expect(parseBuildlog('# Build Log\n')).toBeNull()
    expect(parseBuildlog('## Build #1 — 1.0.0+1 (2026-11-16 09:00)\n- **Mode:** release\n')).toBeNull()
  })

  test('control characters from a file never reach the screen', () => {
    expect(clean('ok\u001b[31m\nred')).toBe('ok [31m red')
  })
})

describe('explore, ASO and kickoff sources', () => {
  const exploreState = JSON.stringify({
    version: 1, mode: 'default', created_at: iso(3_600_000), updated_at: iso(60_000),
    stages: { intake: { status: 'done' }, 'prior-art': { status: 'done', note: '14 records' }, demand: { status: 'running', started_at: iso(60_000) } },
    log: [],
  })
  const index = JSON.stringify({
    counts: { total: 42, invalid: 2 }, empty_required: ['demand'],
    verification: { present: true, total: 5, upheld: 3, weakened: 1, refuted: 1, unverifiable: 0 },
  })

  test('explore: current stage, stages done, evidence and verification', () => {
    const r = exploreSource('explore', 'explore', parseExploreState(exploreState)!, parseEvidenceIndex(index), NOW - 60_000, NOW, '/p/docs/explore')
    expect(r.state).toBe('running')
    expect(r.segment).toBe('explore · demand · 2 done · quiet 1m')
    expect(r.facts.find((f) => f.label === 'evidence')?.value).toBe('42 records, 2 invalid')
    expect(r.facts.find((f) => f.label === 'verified')).toMatchObject({ value: '3 upheld, 1 weakened, 1 refuted, 0 unverifiable', isWarning: true })
    expect(r.warnings).toContain('2 invalid evidence records')
  })

  test('explore: a failed stage, and a run that finished', () => {
    const failed = parseExploreState(exploreState.replace('"running"', '"failed"'))!
    expect(exploreSource('explore', 'explore', failed, null, NOW - 60_000, NOW, '/p').state).toBe('failed')
    const finished = parseExploreState(exploreState.replace('"running"', '"done"').replace(iso(60_000), iso(3_600_000)))!
    const r = exploreSource('explore', 'explore', finished, null, NOW - 3_600_000, NOW, '/p')
    expect(r.state).toBe('finished')
    expect(liveRuns([r], NOW)).toEqual([])
  })

  test('ASO: the running step and the counts', () => {
    const st = parseAsoState(JSON.stringify({
      schema: 2, app: 'Fake App', mode: 'run', updatedAt: iso(30_000),
      steps: [{ name: 'brief', status: 'done' }, { name: 'competitive', status: 'done' }, { name: 'keywords', status: 'running' }],
      dataSources: [{ name: 'appfigures', status: 'unavailable' }],
    }))!
    const r = asoSource(st, NOW - 30_000, NOW, '/p/aso')
    expect(r.segment).toBe('aso run · keywords · 2 done')
    expect(r.facts.find((f) => f.label === 'no data')?.value).toBe('appfigures')
  })

  test('kickoff: n of m from the steps written up front', () => {
    const steps = Object.fromEntries(['preflight', 'extract', 'intake', 'create', 'identity', 'deps'].map((s, i) => [s, { status: i < 5 ? 'done' : 'running' }]))
    const st = parseKickoffState(JSON.stringify({ schema_version: 1, kind: 'flutter', updated_at: iso(10_000), identity: { product_name: 'Fake' }, steps }))!
    const r = kickoffSource(st, NOW - 10_000, NOW, '/p')
    expect(r.progress).toEqual({ done: 5, total: 6 })
    expect(r.segment).toBe('kickoff flutter · deps 5/6')
  })

  test('a just-ended run shows briefly, an abandoned one not at all', () => {
    const ended = { ...buildRun, state: 'finished' as const, updatedAtMs: NOW - 60_000 }
    expect(liveRuns([ended], NOW)).toHaveLength(1)
    expect(liveRuns([{ ...ended, updatedAtMs: NOW - 10 * 60_000 }], NOW)).toHaveLength(0)
    expect(liveRuns([{ ...buildRun, state: 'stale' as const, updatedAtMs: NOW - 7 * 3_600_000 }], NOW)).toHaveLength(0)
  })
})

describe('the row of live runs', () => {
  const exploreRun = exploreSource('explore', 'explore', parseExploreState(JSON.stringify({
    version: 1, mode: 'default', updated_at: iso(60_000),
    stages: { intake: { status: 'done' }, demand: { status: 'running', started_at: iso(60_000) } }, log: [],
  }))!, null, NOW - 60_000, NOW, '/p/docs/explore')

  test('one live run shows its own segment at the width that holds it', () => {
    const items = runItems([buildRun])
    expect(rowText(fitRow(items, 80))).toBe('build android,ios · uploading? quiet 3m · 1.4.0+52')
    expect(rowText(fitRow(items, 30))).toBe('build uploading? quiet 3m')
  })

  test('two live runs share one segment that names the command', () => {
    expect(rowText(fitRow(runItems([buildRun, exploreRun]), 80))).toBe('2 runs live · /nextc-runs')
    expect(rowText(fitRow(runItems([]), 80))).toBe('')
  })

  test('a stale or failed run takes the warning colour, a live one does not', () => {
    expect(fitRow(runItems([buildRun]), 80).parts[0]!.isWarning).toBe(false)
    expect(fitRow(runItems([{ ...buildRun, state: 'stale' }]), 80).parts[0]!.isWarning).toBe(true)
    expect(fitRow(runItems([buildRun, { ...exploreRun, state: 'failed' }]), 80).parts[0]!.isWarning).toBe(true)
  })

  test('never wider than the band, whatever the width', () => {
    for (const runs of [[buildRun], [buildRun, exploreRun]]) {
      for (let columns = 20; columns <= 200; columns += 7) {
        expect(rowText(fitRow(runItems(runs), columns)).length).toBeLessThanOrEqual(columns)
      }
    }
  })

  test('a pane opens for the newest live run of the kind asked for, else the newest', () => {
    expect(pickRun([buildRun, exploreRun], '', NOW)?.kind).toBe('explore')
    expect(pickRun([buildRun, exploreRun], 'build', NOW)?.kind).toBe('build')
    const old = { ...buildRun, state: 'finished' as const, updatedAtMs: NOW - 3_600_000 }
    expect(pickRun([old], 'build', NOW)).toBe(old)
    expect(pickRun([old], 'aso', NOW)).toBeNull()
  })
})
