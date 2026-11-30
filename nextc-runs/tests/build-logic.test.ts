import { expect, test } from 'claude-code/testing'

import { buildCard, isBuildCommand, noteBuildEnd, noteBuildStart, runForCall } from '../hooks/lib/build'
import { DONE_GAP_MS, activeRunIds, agentsDoneText, autopilotEndedText, doneAfterMs, doneNoticeOf, endedRuns, runDoneText, turnDoneText } from '../hooks/lib/done'

const NOW = Date.parse('2026-11-16T10:00:00Z')

test('build commands are recognised; looking at a build is not building', () => {
  for (const c of ['bundle exec fastlane ios beta', 'cd ios && fastlane beta', 'flutter build ipa --release', './gradlew assembleRelease', 'xcodebuild -workspace A archive', '/Applications/Unity/Hub/Editor/6000.0.1f1/Unity.app/Contents/MacOS/Unity -quit -batchmode -executeMethod BuildScript.BuildAndroid']) {
    expect(isBuildCommand(c)).toBe(true)
  }
  for (const c of ['fastlane lanes', 'flutter build --help', 'flutter analyze', 'xcodebuild -version', 'grep fastlane README.md', 'echo done', 42]) {
    expect(isBuildCommand(c)).toBe(false)
  }
})

const RUN = { id: 'build:/w', kind: 'build', title: 'build 1.4.0+52', state: 'running', progress: null, step: 'uploading?', updatedAtMs: NOW, facts: [], warnings: [], segment: 'build ios · 1.4.0+52', short: 'build 1.4.0+52' } as never

test('the build card says what is building, for how long, and how it ended', () => {
  let calls = noteBuildStart({}, 't1', NOW - 130_000)
  const base = { call: calls.t1, run: RUN, now: NOW, isErrored: false, isInterrupted: false }
  expect(buildCard({ ...base, isRunning: true }).text).toBe('build 1.4.0+52 · uploading? · running 2m 10s')
  calls = noteBuildEnd(calls, 't1', NOW)
  const done = { ...base, call: calls.t1, now: NOW + 500_000, isRunning: false }
  expect(buildCard({ ...done, run: { ...(RUN as object), state: 'finished' } as never }).text).toBe('build 1.4.0+52 · finished in 2m 10s')
  expect(buildCard({ ...done, isErrored: true })).toEqual({ text: 'build 1.4.0+52 · command failed after 2m 10s · see the output above', isWarning: true })
  expect(buildCard({ ...done, run: null }).text).toBe('build · command finished in 2m 10s')
  expect(buildCard({ ...done, isInterrupted: true }).text).toBe('build 1.4.0+52 · interrupted after 2m 10s')
})

test('only the newest build calls are kept', () => {
  let calls = {}
  for (let i = 0; i < 30; i++) calls = noteBuildStart(calls, `t${i}`, NOW + i)
  expect(Object.keys(calls).length).toBe(20)
  expect((calls as Record<string, unknown>).t0).toBeUndefined()
})

test('a run that was running and now has an outcome has ended', () => {
  const runs = [{ id: 'a', state: 'finished' }, { id: 'b', state: 'running' }, { id: 'c', state: 'failed' }] as never
  expect(endedRuns(['a', 'b'], runs).map((r) => r.id)).toEqual(['a'])
  expect(doneAfterMs(undefined)).toBe(60_000)
  expect(doneAfterMs(5)).toBe(10_000)
  expect(doneAfterMs(0)).toBe(60_000)
  expect(doneAfterMs('120')).toBe(120_000)
})
test('more build command forms; quoted mentions are not builds', () => {
  for (const c of ['fvm flutter build ipa', 'time flutter build apk', './gradlew clean assembleRelease', './gradlew -p android bundleRelease', './gradlew :app:bundleRelease', 'xcrun xcodebuild archive', 'FASTLANE_SKIP_UPDATE_CHECK=1 fastlane beta', 'cd ios && bundle exec fastlane ios beta']) {
    expect(isBuildCommand(c)).toBe(true)
  }
  for (const c of ['flutter build ios-framework', 'echo "fastlane beta"', 'git commit -m "feat: fastlane beta"', './gradlew tasks', './gradlew clean']) {
    expect(isBuildCommand(c)).toBe(false)
  }
})

test('a background build never reads as finished from the command; an old buildlog entry is not this build', () => {
  const calls = noteBuildEnd(noteBuildStart({}, 'bg', NOW - 120_000, true), 'bg', NOW - 119_000)
  expect(calls.bg!.endedAtMs).toBe(null)
  const base = { call: calls.bg, now: NOW, isRunning: false, isErrored: false, isInterrupted: false }
  expect(buildCard({ ...base, run: RUN }).text).toBe('build 1.4.0+52 · started in the background · uploading? · 2m 00s ago')
  expect(buildCard({ ...base, run: null }).text).toBe('build · started in the background · 2m 00s ago')
  expect(buildCard({ ...base, run: { ...(RUN as object), state: 'failed' } as never })).toEqual({ text: 'build 1.4.0+52 · failed', isWarning: true })
  const old = { ...(RUN as object), state: 'failed', updatedAtMs: NOW - 900_000 } as never
  expect(runForCall(old, calls.bg!)).toBe(null)
  expect(runForCall(RUN, calls.bg!)).toBe(RUN)
  expect(runForCall({ ...(RUN as object), state: 'finished', updatedAtMs: NOW } as never, calls.bg!)).not.toBe(null)
  expect(activeRunIds([{ id: 'a', state: 'stale' }, { id: 'b', state: 'finished' }, { id: 'c', state: 'running' }] as never)).toEqual(['a', 'c'])
})


test('the done notice option picks the toast, the chime, both or neither', () => {
  expect(doneNoticeOf('toast+sound')).toEqual({ isToast: true, isSound: true })
  expect(doneNoticeOf('toast')).toEqual({ isToast: true, isSound: false })
  expect(doneNoticeOf('sound')).toEqual({ isToast: false, isSound: true })
  expect(doneNoticeOf('off')).toEqual({ isToast: false, isSound: false })
  expect(doneNoticeOf(undefined)).toEqual({ isToast: true, isSound: true })
  expect(doneNoticeOf('nonsense')).toEqual({ isToast: true, isSound: true })
})

test('the notice texts', () => {
  expect(turnDoneText(130_000)).toBe('Turn finished after 2m 10s.')
  expect(runDoneText({ title: 'build 1.4.0+52', state: 'finished' } as never)).toBe('build 1.4.0+52: finished.')
  expect(autopilotEndedText('fake-run')).toBe('Autopilot fake-run has ended.')
  expect(agentsDoneText).toBe('All agents have finished.')
  expect(DONE_GAP_MS).toBe(4000)
})
