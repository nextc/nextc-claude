import { expect, test } from 'claude-code/testing'

import { correctionOf, lessonPrompt } from '../hooks/lib/lesson'
import { checkLabel, checksOf, emptyProof, extraChecks, isShellEdit, noteCheck, noteCodeEdit, noteUnseen, proofLine, proofState } from '../hooks/lib/proof'

const NOW = Date.parse('2026-11-17T10:00:00Z')

test('check commands are recognised by tool and subcommand; the label never carries arguments', () => {
  const cases: [string, string | null][] = [
    ['flutter analyze', 'flutter analyze'],
    ['cd app && fvm flutter test test/a_test.dart --token=abc', 'flutter test'],
    // A /flutter-visual-proof render exits 0 whatever the screen looks like: not a check.
    ['flutter test tool/visual/screens_test.dart --dart-define=VP_SCREENS=home', null],
    ['flutter test --reporter compact ./tool/visual/screens_test.dart', null],
    ['flutter test /Users/x/app/tool/visual/screens_test.dart', null],
    ['flutter analyze && flutter test tool/visual/screens_test.dart', 'flutter analyze'],
    ['dart analyze lib', 'dart analyze'],
    ['npx tsc --noEmit', 'tsc'],
    ['npm run typecheck', 'npm typecheck'],
    ['pnpm test -- auth', 'pnpm test'],
    ['go vet ./...', 'go vet'],
    ['cargo clippy -- -D warnings', 'cargo clippy'],
    ['pytest tests/test_auth.py', 'pytest'],
    ["node --test 'tests/*.test.mjs'", 'node --test'],
    ['./gradlew -PstorePassword=hunter2 :app:testDebugUnitTest', 'gradlew test'],
    ['claude plugin test ./nextc-turn', 'claude plugin test'],
    ['dotnet test Game.sln', 'dotnet test'],
    ['dotnet build Game.sln', null],
    ['go build ./...', null],
    ['tsc --version', null],
    ['tsc -w', null],
    ['tsc-watch', null],
    ['npm test --help', null],
    ['npm run lint:fix', null],
    ['npm run check-updates', null],
    ['eslint --fix src', null],
    ['ruff format .', null],
    ['./gradlew assembleRelease -x test', null],
    ['git commit -m "wip; npm test"', null],
    ['echo "(tsc"', null],
    ['echo flutter analyze', null],
    ['git commit -m "run flutter test"', null],
    ['flutter build ipa', null],
    ['ls', null],
  ]
  for (const [command, want] of cases) expect(checkLabel(command)).toBe(want)
  expect(checkLabel('node scripts/validate.js', extraChecks('validate\\.js'))).toBe('project check')
  expect(checkLabel('node scripts/validate.js', extraChecks('('))).toBe(null)
  expect(checkLabel(42)).toBe(null)
})

test('proof follows the code: an edit clears the checks, a pass verifies, a later pass replaces a failure', () => {
  let p = noteCodeEdit(emptyProof(), 'lib/a.dart')
  expect(proofState(p)).toBe('unverified')
  p = noteCheck(p, 'flutter analyze', true, NOW)
  expect(proofLine(p)).toBe('checked · flutter analyze ✓')
  p = noteCheck(p, 'flutter test', false, NOW)
  expect(proofLine(p)).toBe('check failed · flutter analyze ✓ · flutter test ✗')
  p = noteCheck(p, 'flutter test', true, NOW)
  expect(proofState(p)).toBe('verified')
  p = noteCodeEdit(p, 'lib/b.dart')
  expect(proofState(p)).toBe('unverified')
  expect(proofLine(p)).toBe('not checked · 2 code files changed, no check ran after the last edit')
  expect(proofLine(noteUnseen(p, 'flutter test'))).toBe('not checked · 2 code files changed, flutter test ran piped, chained or in the background, so the result was not seen')
  expect(proofLine(emptyProof())).toBe(null)
})

test('a correction that carries a credential, in any common format, is not kept', () => {
  const secrets = {
    openai: 'sk-proj1234',
    slack: 'xoxb-1234-abcd',
    slackUser: 'xoxp-1234-abcd',
    stripeLive: 'sk_live_abc',
    stripeTest: 'sk_test_abc',
    stripeRestricted: 'rk_live_abc',
    stripeWebhook: 'whsec_abc',
    githubFine: 'github_pat_11ABC',
    githubOauth: 'gho_abc',
    githubUser: 'ghu_abc',
    githubServer: 'ghs_abc',
    githubRefresh: 'ghr_abc',
    google: 'AIzaSyA-bc',
    awsKey: 'AKIAABCDEFGH',
    awsSession: 'ASIAABCDEFGH',
    userinfo: 'postgres://admin:hunter2@db.example.com/app',
    bearerHeader: 'Authorization: Bearer abc',
    bearer: 'Bearer abc',
    longDashed: 'abcd-efgh-ijkl-mnop-qrst-uvwx',
    longUnderscored: 'abcd_efgh_ijkl_mnop_qrst_uvwx',
  }
  for (const [format, secret] of Object.entries(secrets)) expect([format, correctionOf(`no, use ${secret} instead`)]).toEqual([format, null])
})

test('corrections are noticed by how they open; tasks, commands and long prompts are not', () => {
  for (const t of ['no, use the minor version', "that's not what I asked", 'you should have run the tests', "don't commit yet", 'should increase minor, not patch', 'I said keep the first three', 'never commit without asking', 'why did you skip the tests?', 'no, put it in docs/plugins.md', "don't edit lib/main.dart again"]) {
    expect(correctionOf(t)).toBe(t)
  }
  for (const t of ['add a login screen', '/nextc-lesson', 'what is next?', 'Should we use Riverpod?', 'Stop the dev server', 'no, the api key is sk-abc123', 'no, the password is hunter2', `no ${'x'.repeat(500)}`, 42]) expect(correctionOf(t)).toBe(null)
  expect(lessonPrompt('no, use "minor"', 'nextc-ecc:learn-eval')).toBe('/nextc-ecc:learn-eval I corrected you: "no, use \'minor\'". Record the lesson where it will load next time.')
  expect(lessonPrompt('no', null)).toContain('Record this lesson where it will load next time')
})

test('a check is trusted only when the command\'s exit status is the check\'s', () => {
  const trust = (c: string) => checksOf(c).map((x) => `${x.label}:${x.isTrusted}`)
  expect(trust('flutter test')).toEqual(['flutter test:true'])
  expect(trust('cd app && flutter analyze && flutter test')).toEqual(['flutter analyze:true', 'flutter test:true'])
  expect(trust('flutter test 2>&1 | tail -20')).toEqual(['flutter test:false'])
  expect(trust('flutter test; echo done')).toEqual(['flutter test:false'])
  expect(trust('flutter test || true')).toEqual(['flutter test:false'])
  expect(trust('test -d app || flutter test')).toEqual(['flutter test:false'])
  expect(trust('npm run lint; npm test')).toEqual(['npm lint:false', 'npm test:true'])
  expect(checksOf('x'.repeat(5000))).toEqual([])
})

test('shell commands that rewrite files count as edits; reading commands do not', () => {
  for (const c of ["sed -i '' -e 's/a/b/' lib/a.dart", 'cd app && dart format lib', 'git checkout -- lib/a.dart', 'git stash pop', 'npx eslint --fix src', 'prettier --write .']) expect(isShellEdit(c)).toBe(true)
  for (const c of ['sed -n 1,5p lib/a.dart', 'git status', 'git log -3', 'git commit -m "git checkout later"', 'dart analyze', 'ls', 'git checkout -b feature', 'git checkout -B feature', 'git stash list', 'git stash show -p', 'git apply --check p.diff', 'git merge --dry-run x', 42]) expect(isShellEdit(c)).toBe(false)
})

test('a lone & backgrounds a check, so its result is not trusted; && and 2>&1 do not', () => {
  expect(checksOf('npm test &')).toEqual([{ label: 'npm test', isTrusted: false }])
  expect(checksOf('npm run lint && npm test &').map((c) => c.isTrusted)).toEqual([false, false])
  expect(checksOf('npm test 2>&1')).toEqual([{ label: 'npm test', isTrusted: true }])
  expect(checksOf('npm test &> out.log')).toEqual([{ label: 'npm test', isTrusted: true }])
  expect(isShellEdit('npm test & sed -i s/a/b/ a.ts')).toBe(true)
})
