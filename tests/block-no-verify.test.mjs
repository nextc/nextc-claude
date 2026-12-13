// nextc-ecc's block-no-verify hook.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../nextc-ecc/hooks/scripts/block-no-verify.js', import.meta.url));
const { check, run } = createRequire(import.meta.url)(SCRIPT);

const ALLOWED = [
  'git add -A && git commit -m "feat: S1" && grep -n foo ledger.md',
  'git commit -m "x"; sed -n 1,5p file',
  'git commit -m x | head -n 3',
  'echo -n hi && git commit -m "y"',
  'git log -n 5',
  'git push -n origin main',
  'git commit -m "-n is in the message"',
  'git commit -m -n',
  'git commit -am "fix"',
  'git commit -m"no"',
  'git -C repo commit -m "ok" && npm run deploy -- -n',
  'git status # git commit -n',
  'git merge -n feature',
  'git commit --amend --no-edit',
];

const HISTORY_READ = 'GIT_DIR=./.git GIT_WORK_TREE=. GIT_INDEX_FILE=/dev/null GIT_NO_LAZY_FETCH=1 git --no-pager --attr-source=HEAD -c core.fsmonitor= -c core.hooksPath=/dev/null -c core.multiPackIndex=false -c core.attributesFile=/dev/null -c log.follow=false -c log.showSignature=false';

const ALLOWED_WITH_HOOKS_OFF = [
  'git -c core.fsmonitor= -c core.hooksPath=/dev/null --version',
  `GIT_DIR="$(mktemp -d)" git -c core.fsmonitor= -c core.hooksPath=/dev/null config --file "$PWD/./.git/config" --no-includes --name-only --get-regexp '^(include|includeif)\\.|^mailmap\\.|^extensions\\.(worktreeconfig|refstorage)$|^diff\\.orderfile$'`,
  `${HISTORY_READ} blame --no-textconv --no-ignore-revs-file HEAD -- CLAUDE.md 2>/dev/null`,
  `${HISTORY_READ} log --format='%h %ad %s' -- CLAUDE.md 2>/dev/null`,
  `${HISTORY_READ} log -1 --format='%h %ad%n%B' bac382a -- 2>/dev/null`,
  'git -ccore.hooksPath=/dev/null -c log.showSignature=false log -n 5',
  'git -c core.hooksPath=/dev/null -c log.showsignature=FALSE log -3 --format=%s main -- -p',
  'git -c core.hooksPath=/dev/null -c core.fsmonitor=false blame --no-textconv HEAD -- --contents',
  'git -c core.hooksPath=/dev/null config --list',
  'git -c core.hooksPath=/dev/null config --file=.git/config --get user.name',
  'git -c core.fsmonitor=false -ccore.multipackindex=FALSE -c CORE.HOOKSPATH=/dev/null --version',
  'git -c core.hooksPath=/dev/null -c log.showSignature=false log -n 5 && git commit -m x',
];

const LOG = 'git -c core.hooksPath=/x -c log.showSignature=false';
const BLAME = 'git -c core.hooksPath=/x -c core.fsmonitor=';

const BLOCKED_WITH_HOOKS_OFF = [
  'git -c core.hooksPath=/dev/null',
  'git -c core.hooksPath=/dev/null status',
  'git -c core.hooksPath=/dev/null push',
  'git -c core.hooksPath=/dev/null revert HEAD',
  'git -c core.hooksPath=/dev/null pull',
  'git -c core.hooksPath=/dev/null checkout main',
  'git -c core.hooksPath=/dev/null $SUB',
  'git -c core.hooksPath=/dev/null \\\ncommit -m x',
  `${LOG} --attr-source log commit -m x`,
  `${LOG} -C repo log`,
  `${LOG} --exec-path=/tmp/bin log`,
  `${LOG} -c core.pager="git commit -m x" log`,
  `${LOG} -c alias.log=commit log`,
  `${LOG} -c diff.external=/tmp/run log`,
  `${LOG} -c core.fsmonitor=/tmp/run log`,
  `${LOG} -c log.showSignature=true log`,
  `${LOG} -c core.attributesFile=/tmp/attrs log`,
  `${LOG} -c core.multiPackIndex=true log`,
  `${LOG} -c log.follow=true log`,
  `${LOG} -c log.follow log`,
  `${LOG} --paginate log`,
  `${LOG} --version commit -m x`,
  'git -c core.hooksPath=/x log -n 5',
  `${LOG} log -p`,
  `${LOG} log -1 --patch`,
  `${LOG} log --ext-diff -p`,
  `${LOG} log --show-signature`,
  `${LOG} log --format=%G?`,
  `${LOG} log --stat`,
  `${LOG} log -S needle`,
  `${LOG} log --format %s`,
  `${BLAME} blame --no-textconv f.txt`,
  `${BLAME} blame --no-textconv -- f.txt`,
  `${BLAME} blame HEAD -- f.txt`,
  `${BLAME} blame HEAD -- --no-textconv`,
  `${BLAME} blame --no-textconv --textconv HEAD -- f.txt`,
  `${BLAME} blame --no-textconv --contents /tmp/x HEAD -- f.txt`,
  'git -c core.hooksPath=/x blame --no-textconv HEAD -- f.txt',
  'git -c core.hooksPath=/x -c log.showSignature=false blame --no-textconv HEAD -- f.txt',
  'git -c core.hooksPath=/x config --get-all core.pager',
  'git -c core.hooksPath=/x config -l',
  'git -c core.hooksPath=/x config --global --list',
  'git -c core.hooksPath=/x config -f .git/config --get core.pager',
  'git -c core.hooksPath=/x config --name-only --no-includes',
  `GIT_PAGER=/tmp/run ${LOG} log`,
  `GIT_EXTERNAL_DIFF=/tmp/run ${LOG} log`,
  `sudo ${LOG} log`,
  'git -c core.hooksPath=/x config core.pager /tmp/run',
  'git -c core.hooksPath=/x config --get core.pager --edit',
  'git -c core.hooksPath=/x config --unset core.pager',
  'git -c core.hooksPath=/x config --file --get core.pager /tmp/run',
  'git -c core.hooksPath=/x config set core.pager /tmp/run',
  'git --config-env=core.hooksPath=EMPTY commit -m x',
  'git --config-env core.hooksPath=EMPTY commit -m x',
  'git --config-env=core.hooksPath=EMPTY -c log.showSignature=false log',
  `${LOG} --config-env=core.pager=RUN log`,
  'sh -c "git -c core.hooksPath=/dev/null commit -m x"',
  'git -c core.hooksPath=/dev/null -c log.showSignature=false log -n 5 && git -c core.hooksPath=/dev/null commit -m x',
];

const BLOCKED = [
  'git commit --no-verify -m x',
  'git commit -n -m x',
  'git commit -nm x',
  'git commit -an -m x',
  'git commit -m x -n',
  'git push --no-verify',
  'git merge --no-verify x',
  'git -c core.hooksPath=/dev/null commit -m x',
  'git -c "core.hooksPath=" commit -m x',
  'git -c core.hookspath=/tmp commit -m x',
  'git -ccore.hooksPath=/x commit -m x',
  'sh -c "git commit -n -m x"',
  "bash -c 'git commit --no-verify'",
  'eval "git commit -n -m x"',
  'echo "$(git commit -n -m x)"',
  'x=`git commit -n -m y`',
  '(cd repo && git commit -n -m x)',
  'grep -n a f; git commit -n -m x',
  '/usr/bin/git commit -n -m x',
  'git -C repo --git-dir .git commit -n -m x',
  'g\\it commit -n',
  'git commit -m "a;" -n',
];

test('allows -n that belongs to another command or a message', () => {
  for (const c of ALLOWED) assert.equal(check(c), null, c);
});

test('blocks every hook-bypass form', () => {
  for (const c of BLOCKED) assert.ok(check(c), c);
});

test('allows a core.hooksPath override on a read that runs neither a hook nor a config-named program', () => {
  for (const c of ALLOWED_WITH_HOOKS_OFF) assert.equal(check(c), null, c);
});

test('blocks a core.hooksPath override beside anything that is not a listed read', () => {
  for (const c of BLOCKED_WITH_HOOKS_OFF) assert.equal(check(c), 'Overriding core.hooksPath', c);
});

test('the denial of an override says which reads may carry one, and other denials do not', () => {
  const denied = (command) => run(JSON.stringify({ tool_input: { command } })).stderr;
  assert.match(denied('git -c core.hooksPath=/dev/null status'), /Git hooks must not be bypassed\. An override passes only on `git --version`.* blame --no-textconv <rev> -- <path>`/);
  assert.match(denied('git commit --no-verify -m x'), /Git hooks must not be bypassed\.$/);
});

test('run() blocks with exit 2, allows bad or empty input, and refuses truncated input', () => {
  assert.equal(run(JSON.stringify({ tool_input: { command: BLOCKED[0] } })).exitCode, 2);
  assert.equal(run(JSON.stringify({ tool_input: { command: ALLOWED[0] } })).exitCode, 0);
  assert.equal(run('not json').exitCode, 0);
  assert.equal(run('{}', { truncated: true }).exitCode, 2);
});

test('as a process: exit codes, the reason on stderr, and nothing on stdout', () => {
  for (const [command, want] of [[ALLOWED[0], 0], [BLOCKED[0], 2]]) {
    const input = JSON.stringify({ tool_name: 'Bash', tool_input: { command } });
    const r = spawnSync('node', [SCRIPT], { input, encoding: 'utf8' });
    assert.equal(r.status, want, command);
    if (want === 0) assert.equal(r.stdout, '');
    else assert.match(r.stderr, /^BLOCKED: /);
  }
});
