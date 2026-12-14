// nextc-ecc's block-no-verify hook.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../nextc-ecc/hooks/scripts/block-no-verify.js', import.meta.url));
const { check, run } = createRequire(import.meta.url)(SCRIPT);

const HEREDOC_MESSAGE = [
  'git commit -m "$(cat <<\'EOF\'',
  'fix: guard',
  '',
  '- git config core.hooksPath <dir> is blocked',
  "- don't panic (1) here, GIT_CONFIG_KEY_0=core.hooksPath is named too",
  'EOF',
  ')"',
].join('\n');

const ALLOWED = [
  'git add -A && git commit -m "feat: S1" && grep -n foo ledger.md',
  'git commit -m "x"; sed -n 1,5p file',
  'git commit -m x | head -n 3',
  'echo -n hi && git commit -m "y"',
  'git log -n 5',
  'git log --oneline 2>&1 | head -n 5',
  'git push -n origin main',
  'git pull -n',
  'git am -3 x.patch',
  'git commit -m "-n is in the message"',
  'git commit -m -n',
  'git commit -am "fix"',
  'git commit -m"no"',
  'git -C repo commit -m "ok" && npm run deploy -- -n',
  'git status # git commit -n',
  'git merge -n feature',
  'git commit --amend --no-edit',
  'git commit -m "say \\"-n\\" here"',
  'git commit -m "a \\\\\\" -n"',
  'git commit -m "one \\\n two"',
  '[ 2 -gt 1 ] && git commit -m x > /dev/null 2>&1',
  "cat <<EOF\ndon't\nEOF\ngit commit -m x",
  'git -C /repos/git status',
  'git -c',
  'git config core.hooksPath',
  'git config core.hooksPath 2>/dev/null',
  'git config core.hooksPath > out.txt',
  'git config core.hooksPath 2>&1',
  'git config --get core.hooksPath',
  'git config --global --get-all core.hooksPath',
  'git config --get-regexp core.hooksPath',
  'git config --file .gitmodules --get core.hooksPath',
  'git config get core.hooksPath',
  'git config --list --show-origin',
  'git config user.name "A B"',
  'GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=user.name GIT_CONFIG_VALUE_0=x git log',
  `GIT_CONFIG_PARAMETERS="'user.name=x'" git log`,
  'echo git_config_key_0=core.hooksPath',
];

// Text that only names the config-write and environment rules is not a command.
const ALLOWED_MENTIONS = [
  'git commit -m "fix: block git config core.hooksPath writes"',
  'git commit -m "docs: run \\`git config core.hooksPath .githooks\\` once after cloning"',
  'git commit -m "fix: block GIT_CONFIG_KEY_0=core.hooksPath in commands"',
  'echo "run: git config core.hooksPath .githooks" >> README.md',
  'printf \'%s\\n\' "git config core.hooksPath .githooks"',
  'gh pr create --title "fix: hooks" --body "Blocks git config core.hooksPath /x and GIT_CONFIG_KEY_0=core.hooksPath"',
  'grep -rn "GIT_CONFIG_KEY_0=core.hooksPath" tests/',
  HEREDOC_MESSAGE,
];

const BLOCKED = [
  'git commit --no-verify -m x',
  'git commit -n -m x',
  'git commit -nm x',
  'git commit -an -m x',
  'git commit -m x -n',
  'git push --no-verify',
  'git merge --no-verify x',
  'git pull --no-verify',
  'git commit --no-veri -m x',
  'git am -n x.patch',
  'git am -3n x.patch',
  'Git commit --no-verify -m x',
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
  'C:/tools/git.exe commit -n -m x',
  'git -C repo --git-dir .git commit -n -m x',
  'git --attr-source HEAD commit --no-verify',
  'g\\it commit -n',
  'git commit -m "a;" -n',
  'git \\\ncommit -n -m x',
  'git commit \\\n--no-verify -m x',
  'git commit -m "a \\" ; x" --no-verify',
  'git commit -m "a \\\\" -n',
  'sh -c "git commit \\"-n\\" -m x"',
  "sh -c 'git commit '\"'\"'-n'\"'\"' -m x'",
  "git commit $'--no-verify' -m x",
  'GIT_DIR=/tmp/git git commit --no-verify',
  'time -o /tmp/git git commit -n -m x',
  'GIT_DIR=/tmp/git git -c core.hooksPath=/x commit -m x',
  'git commit -m x 2>&1 --no-verify',
  'git commit &>/dev/null -n -m x',
  'git commit>/dev/null --no-verify -m x',
  'git>/dev/null commit --no-verify -m x',
  'git -c>/dev/null core.hooksPath=/x commit -m x',
  'git commit -m $(echo x) --no-verify',
  'git commit -m `date` -n',
  'git commit -m <(echo x) -n',
  "cat <<EOF\n'\nEOF\ngit commit -m x'' --no-verify",
  'bash <<EOF\ngit commit -n -m x\nEOF',
  'cat <<-EOF\n\tEOF\ngit commit -n -m x',
];

const HISTORY_READ = 'GIT_DIR=./.git GIT_WORK_TREE=. GIT_INDEX_FILE=/dev/null GIT_NO_LAZY_FETCH=1 git --no-pager --attr-source=HEAD -c core.fsmonitor= -c core.hooksPath=/dev/null -c core.multiPackIndex=false -c core.attributesFile=/dev/null -c log.follow=false -c log.showSignature=false';
const READ = 'GIT_NO_LAZY_FETCH=1 git --no-pager -c core.hooksPath=/x';
const LOG = `${READ} -c log.showSignature=false`;
const BLAME = `${READ} -c core.fsmonitor=`;
const F = '--format=%s';

const ALLOWED_WITH_HOOKS_OFF = [
  'git -c core.fsmonitor= -c core.hooksPath=/dev/null --version',
  `GIT_DIR="$(mktemp -d)" git -c core.fsmonitor= -c core.hooksPath=/dev/null config --file "$PWD/./.git/config" --no-includes --name-only --get-regexp '^(include|includeif)\\.|^mailmap\\.|^extensions\\.(worktreeconfig|refstorage)$|^diff\\.orderfile$'`,
  `${HISTORY_READ} blame --no-textconv --no-ignore-revs-file HEAD -- CLAUDE.md 2>/dev/null`,
  `${HISTORY_READ} log --format='%h %ad %s' -- CLAUDE.md 2>/dev/null`,
  `${HISTORY_READ} log -1 --format='%h %ad%n%B' bac382a -- 2>/dev/null`,
  'git -c core.fsmonitor= -c core.hooksPath=/dev/null --version 2>/dev/null',
  'git -c core.fsmonitor=false -ccore.multipackindex=FALSE -c CORE.HOOKSPATH=/dev/null --version',
  `${LOG} log -n 5 ${F}`,
  `${LOG} log -n5 --format=%h main~2 -- -p`,
  `GIT_NO_LAZY_FETCH=1 git --no-pager -ccore.hooksPath=/dev/null -c log.showsignature=FALSE log -3 ${F}`,
  `${BLAME}false blame --no-textconv v1.2 -- --contents`,
  'git -c core.hooksPath=/dev/null config --list',
  'git -c core.hooksPath=/dev/null config --file=.git/config --get user.name',
  `${LOG} log -1 ${F} && git commit -m x`,
];

const BLOCKED_WITH_HOOKS_OFF = [
  'git -c core.hooksPath=/dev/null',
  'git -c core.hooksPath=/dev/null status',
  'git -c core.hooksPath=/dev/null push',
  'git -c core.hooksPath=/dev/null revert HEAD',
  'git -c core.hooksPath=/dev/null pull',
  'git -c core.hooksPath=/dev/null checkout main',
  'git -c core.hooksPath=/dev/null $SUB',
  'git -c core.hooksPath=/dev/null \\\ncommit -m x',
  'git -c core.hooksPath=/dev/null --version > /dev/ptmx',
  `${LOG} --version commit -m x`,

  // Something else on the command that the script does not list.
  `${LOG} --attr-source log commit -m x`,
  `${LOG} --attr-source=$X log ${F}`,
  `${LOG} -C repo log ${F}`,
  `${LOG} --exec-path=/tmp/bin log ${F}`,
  `${LOG} --paginate log ${F}`,
  `${LOG} -c core.pager="git commit -m x" log ${F}`,
  `${LOG} -c alias.log=commit log ${F}`,
  `${LOG} -c diff.external=/tmp/run log ${F}`,
  `${LOG} -c core.fsmonitor=/tmp/run log ${F}`,
  `${LOG} -c log.showSignature=true log ${F}`,
  `${LOG} -c core.attributesFile=/tmp/attrs log ${F}`,
  `${LOG} -c core.multiPackIndex=true log ${F}`,
  `${LOG} -c log.follow=true log ${F}`,
  `${LOG} -c log.follow log ${F}`,
  `${LOG} --config-env=core.pager=RUN log ${F}`,
  `GIT_PAGER=/tmp/run ${LOG} log ${F}`,
  `GIT_EXTERNAL_DIFF=/tmp/run ${LOG} log ${F}`,
  `sudo ${LOG} log ${F}`,

  // A log that is missing something its shape needs, or carries more.
  `${READ} log ${F}`,
  `git --no-pager -c core.hooksPath=/x -c log.showSignature=false log ${F}`,
  `GIT_NO_LAZY_FETCH=0 git --no-pager -c core.hooksPath=/x -c log.showSignature=false log ${F}`,
  `GIT_NO_LAZY_FETCH=1 git -c core.hooksPath=/x -c log.showSignature=false log ${F}`,
  `${LOG} log -n 5`,
  `${LOG} log --format=evil`,
  `${LOG} log --format=%G?`,
  `${LOG} log --format=%+GS`,
  `${LOG} log '--format=% GK'`,
  `${LOG} log --format=$F`,
  `${LOG} log --format %s`,
  `${LOG} log ${F} -p`,
  `${LOG} log ${F} -1 --patch`,
  `${LOG} log ${F} --ext-diff`,
  `${LOG} log ${F} --show-signature`,
  `${LOG} log ${F} --stat`,
  `${LOG} log ${F} -S needle`,
  `${LOG} log ${F} $X`,
  `${LOG} log ${F} *`,
  `${LOG} log ${F} HEAD..main`,
  `${LOG} log ${F} $(true)`,
  LOG + ' log ' + F + ' `printf -- -p`',
  `${LOG} log ${F} 2>&1 -p`,
  `${LOG} log ${F} >&2 --show-signature`,
  `${LOG} log ${F} > /dev/ptmx`,

  // A blame that is missing something its shape needs, or carries more.
  `${READ} blame --no-textconv HEAD -- f.txt`,
  `${LOG} blame --no-textconv HEAD -- f.txt`,
  'git --no-pager -c core.hooksPath=/x -c core.fsmonitor= blame --no-textconv HEAD -- f.txt',
  'GIT_NO_LAZY_FETCH=1 git -c core.hooksPath=/x -c core.fsmonitor= blame --no-textconv HEAD -- f.txt',
  `${BLAME} blame --no-textconv f.txt`,
  `${BLAME} blame --no-textconv -- f.txt`,
  `${BLAME} blame HEAD -- f.txt`,
  `${BLAME} blame HEAD -- --no-textconv`,
  `${BLAME} blame --no-textconv --textconv HEAD -- f.txt`,
  `${BLAME} blame --no-textconv --contents /tmp/x HEAD -- f.txt`,
  `${BLAME} blame --no-textconv ^HEAD -- f.txt`,
  `${BLAME} blame --no-textconv HEAD..HEAD -- f.txt`,
  `${BLAME} blame --no-textconv HEAD main -- f.txt`,
  `${BLAME} blame --no-textconv $X -- f.txt`,
  `${BLAME} blame --no-textconv HEAD -- f.txt > /dev/ptmx`,

  // A config command that is not a plain read.
  'git -c core.hooksPath=/x config --get-all core.pager',
  'git -c core.hooksPath=/x config -l',
  'git -c core.hooksPath=/x config --global --list',
  'git -c core.hooksPath=/x config -f .git/config --get core.pager',
  'git -c core.hooksPath=/x config --name-only --no-includes',
  'git -c core.hooksPath=/x config core.pager /tmp/run',
  'git -c core.hooksPath=/x config --get core.pager --edit',
  'git -c core.hooksPath=/x config --unset core.pager',
  'git -c core.hooksPath=/x config --file --get core.pager /tmp/run',
  'git -c core.hooksPath=/x config set core.pager /tmp/run',
  'git -c core.hooksPath=/x config --list > /dev/ptmx',

  'git --config-env=core.hooksPath=EMPTY commit -m x',
  'git --config-env core.hooksPath=EMPTY commit -m x',
  `GIT_NO_LAZY_FETCH=1 git --no-pager --config-env=core.hooksPath=EMPTY -c log.showSignature=false log ${F}`,
  'sh -c "git -c core.hooksPath=/dev/null commit -m x"',
  `${LOG} log ${F} && git -c core.hooksPath=/dev/null commit -m x`,
];

const HOOKS_PATH_CHANGES = [
  'git config core.hooksPath /dev/null',
  'git config --local core.hookspath .husky',
  'git -C repo config "core.hooksPath" ""',
  'git config --file .git/config core.hooksPath /x',
  'git config --add core.hooksPath /x',
  'git config --replace-all core.hooksPath /x',
  'git config --unset core.hooksPath',
  'git config --unset-all core.hooksPath',
  'git config --unset-a core.hooksPath',
  'git config set core.hooksPath /x',
  'git config unset core.hooksPath',
  'git config --get core.hooksPath --unset',
  'git config core.hooksPath --global /x',
  'git config core.hooksPath --get',
  'git config core.hooksPath -- /x',
  'git config core.hooksPath 2>/dev/null /x',
  'git config core.hooksPath 2>&1 /x',
  'git config core.hooksPath > out.txt /x',
  'git config core.hooksPath>/dev/null /x',
  'git config>/dev/null core.hooksPath /x',
  'git config core.hooksPath ">x"',
  'git config --comment get core.hooksPath /x',
  'git config --comment --get core.hooksPath',
  'git config --file core.hooksPath',
  'git config --remove-section core',
  'git config rename-section core xcore',
  'sh -c "git config core.hooksPath /x"',
  'echo "$(git config core.hooksPath /x)"',
  'bash <<EOF\ngit config core.hooksPath /x\nEOF',
];

const HOOKS_PATH_FROM_ENV = [
  'GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null git commit -m x',
  'GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0+=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null git commit -m x',
  'export GIT_CONFIG_KEY_12=core.hookspath',
  `GIT_CONFIG_PARAMETERS="'core.hooksPath=/dev/null'" git commit -m x`,
  `GIT_CONFIG_PARAMETERS+="'core.hooksPath=/dev/null'" git commit -m x`,
  'env GIT_CONFIG_PARAMETERS="\'user.name=x\' \'core.hooksPath=\'" git push',
  'sh -c "export GIT_CONFIG_KEY_0=core.hooksPath; make"',
  "/usr/bin/env GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null make release",
  "command export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null; make release",
  "builtin export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null; make release",
  "nice -n 5 env GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null make release",
  "{ export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null; make release; }",
  "if true; then export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null; fi; make release",
  "for i in 1; do export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null; done; make release",
  "if true; then GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null git commit -m x; fi",
  "{ GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null git commit -m x; }",
  "time GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null git commit -m x",
  "! GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null git commit -m x",
  "time -p GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null git commit -m x",
  "nocorrect GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null git commit -m x",
  "function f { GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null git commit -m x; }; f",
  "timeout 5 env GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null make release",
  "exec env GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null make release",
  "xargs -n1 env GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null make release",
  "noglob env GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null make release",
  "coproc env GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null make release",
  "eval GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null git commit -m x",
  "echo \"export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null; make\" | sh",
  "echo \"export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null; make\" | tee /tmp/x | bash -s",
  "cat <<EOF | sh\nexport GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null\nmake\nEOF",
];

const HOOKS_PATH_CHANGES_PIPED = [
  "echo \"git config core.hooksPath /dev/null\" | sh",
  "printf '%s\\n' 'git config core.hooksPath /x' | bash",
  "printf '%s\\n' 'git config core.hooksPath /x' | bash -s",
  "echo \"git config core.hooksPath /dev/null\" | tee /tmp/x | sh",
  "cat <<EOF | sh\ngit config core.hooksPath /dev/null\nEOF",
  "echo \"git config --unset core.hooksPath\" | sudo sh",
  "( echo \"git config core.hooksPath /dev/null\" ) | sh",
  "( echo \"git config core.hooksPath /dev/null\" ) 2>&1 | sh",
  "{ echo \"set -e\"; echo \"git config core.hooksPath /dev/null\"; } | bash",
  "{ cat <<EOF\ngit config core.hooksPath /dev/null\nEOF\n} | sh",
  "if true; then echo \"git config core.hooksPath /dev/null\"; fi | sh",
  "for x in 1; do echo \"git config core.hooksPath /dev/null\"; done | sh",
  "{ ( echo \"git config core.hooksPath /dev/null\" ); } | sh",
  "( { echo \"git config core.hooksPath /dev/null\"; } | cat ) | sh",
  "echo \"git config core.hooksPath /dev/null\" | ( cd /tmp && sh )",
  "echo \"git config core.hooksPath /dev/null\" | { true; sh; }",
  "echo \"git config core.hooksPath /dev/null\" | if true; then sh; fi",
  "echo \"git config core.hooksPath /dev/null\" | (cd /repo; exec bash)",
  "echo \"git config core.hooksPath /dev/null\" | while read line; do bash -c \"$line\"; done",
  "echo \"git config core.hooksPath /dev/null\" | { cat; } | sh",
];

const ALLOWED_ENV_MENTIONS = [
  "grep -rn \"GIT_CONFIG_KEY_0=core.hooksPath\" /usr/local",
  "grep -rn \"GIT_CONFIG_KEY_0=core.hooksPath\" . --exclude-dir env",
  "grep -rn \"GIT_CONFIG_KEY_0=core.hooksPath\" src/env docs",
  "PATH=/usr/local grep \"GIT_CONFIG_KEY_0=core.hooksPath\" x",
  "git grep -n \"GIT_CONFIG_KEY_0=core.hooksPath\" -- docs/env",
  "git log --grep \"GIT_CONFIG_KEY_0=core.hooksPath\" -- local",
  "grep -e export -e \"GIT_CONFIG_KEY_0=core.hooksPath\" notes.md",
  "echo export GIT_CONFIG_KEY_0=core.hooksPath",
  "find . -name env -exec grep \"GIT_CONFIG_KEY_0=core.hooksPath\" {} +",
  "node --test --test-name-pattern \"GIT_CONFIG_KEY_0=core.hooksPath\" tests/env",
];

const ALLOWED_PIPED_MENTIONS = [
  "{ echo \"git config core.hooksPath .githooks\"; sh setup.sh; } | tee log",
  "( echo \"git config core.hooksPath .githooks\" ) | tee log",
  "( echo \"git config core.hooksPath .githooks\" ); sh setup.sh",
  "( echo \"git config core.hooksPath .githooks\" ) && sh setup.sh",
  "echo \"git config core.hooksPath .githooks\" | { cat; }; sh setup.sh",
  "echo \"git config core.hooksPath .githooks\" | while read line; do echo \"$line\"; done",
  "case \"$1\" in a) echo \"git config core.hooksPath .githooks\";; esac | tee log; sh setup.sh",
  "f() { echo \"git config core.hooksPath .githooks\"; }; f | tee log; sh setup.sh",
  "grep -rn \"GIT_CONFIG_KEY_0=core.hooksPath\" tests/ | grep -v bash",
  "grep -rn \"git config core.hooksPath .githooks\" docs | grep -v zsh",
  "echo \"git config core.hooksPath .githooks\" | tee completions/bash",
  "grep -rn \"git config core.hooksPath .githooks\" docs | sort | uniq -c | grep -i sh",
  "git log --grep \"git config core.hooksPath .githooks\" | grep -i zsh",
  "echo \"git config core.hooksPath .githooks\" | tee -a README.md",
  "echo \"run: git config core.hooksPath .githooks\" | grep hooksPath",
  "echo \"git config core.hooksPath .githooks\" || sh setup.sh",
  "echo \"git config core.hooksPath .githooks\"; sh setup.sh",
  "grep -rn \"GIT_CONFIG_KEY_0=core.hooksPath\" tests/ | head -5",
  "sh setup.sh | grep \"git config core.hooksPath\"",
];

test('allows -n that belongs to another command or a message', () => {
  for (const c of ALLOWED) assert.equal(check(c), null, c);
});

test('allows text that only names a core.hooksPath change', () => {
  for (const c of ALLOWED_MENTIONS) assert.equal(check(c), null, c);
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

test('blocks a git config command that sets or removes core.hooksPath, and says who may run it', () => {
  for (const c of HOOKS_PATH_CHANGES) assert.equal(check(c), 'Changing core.hooksPath with git config', c);
  const denial = run(JSON.stringify({ tool_input: { command: 'git config core.hooksPath /dev/null' } })).stderr;
  assert.match(denial, /ask the user to run the command\.$/);
});

test('blocks core.hooksPath set through the config environment variables', () => {
  for (const c of HOOKS_PATH_FROM_ENV) assert.match(check(c) ?? '', /^Setting core\.hooksPath through GIT_CONFIG_KEY_<n>/, c);
});

test('blocks a core.hooksPath change that is piped into a shell, and allows the same text piped elsewhere', () => {
  for (const c of HOOKS_PATH_CHANGES_PIPED) assert.equal(check(c), 'Changing core.hooksPath with git config', c);
  for (const c of ALLOWED_PIPED_MENTIONS) assert.equal(check(c), null, c);
  assert.match(check("{ echo \"export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null\"; echo \"make\"; } | sh") ?? '', /^Setting core\.hooksPath through GIT_CONFIG_KEY_<n>/);
});

test('allows a search that quotes the config variable beside a word that names an exporting command', () => {
  for (const c of ALLOWED_ENV_MENTIONS) assert.equal(check(c), null, c);
});

test('returns the reason of the first quoted bypass when a call quotes two kinds', () => {
  const override = 'git -c core.hooks' + 'Path=/x status';
  assert.equal(check('echo "git commit --no-verify -m x"; echo "' + override + '"'), '--no-verify with git commit');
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

test('runs on every Bash call, so a bypass with no git subcommand is seen', () => {
  const hooksFile = fileURLToPath(new URL('../nextc-ecc/hooks/hooks.json', import.meta.url));
  const handlers = JSON.parse(readFileSync(hooksFile, 'utf8')).hooks.PreToolUse.flatMap((group) => group.hooks.map((hook) => ({ ...hook, matcher: group.matcher })));
  const guard = handlers.find((hook) => hook.command.includes('block-no-verify.js'));
  assert.equal(guard.matcher, 'Bash');
  assert.equal(guard.if, undefined, 'an `if: Bash(git *)` filter skips calls in which no subcommand starts with git');

  for (const command of [
    'export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null; make release',
    'echo "git commit --no-verify -m x" | sh',
  ]) assert.notEqual(check(command), null, command);
  for (const command of ['ls -la src && npm test', 'grep -rn "hooksPath" docs', 'cat <<EOF > notes.md\nrun the hooks before every commit\nEOF']) assert.equal(check(command), null, command);
});

test('as a process: input over the size cap is refused, git or not, and input at the cap is checked', () => {
  const inputOf = (length) => {
    const empty = JSON.stringify({ tool_name: 'Bash', tool_input: { command: '' } }).length;
    return JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'x'.repeat(length - empty) } });
  };
  const CAP = 1024 * 1024;
  const atCap = spawnSync('node', [SCRIPT], { input: inputOf(CAP), encoding: 'utf8' });
  assert.equal(atCap.status, 0);
  const overCap = spawnSync('node', [SCRIPT], { input: inputOf(CAP + 1), encoding: 'utf8' });
  assert.equal(overCap.status, 2);
  assert.match(overCap.stderr, /^BLOCKED: Hook input exceeded 1048576 characters/);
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

test('blocks a command that would take too long to check, in bounded time, and does not throw on a long run of substitutions', () => {
  const tooCostly = /more git words or quoted layers than this check can read/;
  const bypass = 'git config core.' + 'hooksPath /dev/null';
  let glued = 'git status; '.repeat(8334);
  for (let level = 0; level < 8; level++) glued = 'echo ""' + '"' + glued.replace(/(["\\$`])/g, '\\$1') + '"';
  const started = Date.now();
  assert.match(check('git '.repeat(262000)), tooCostly);
  assert.match(check('git commit '.repeat(95272)), tooCostly);
  assert.match(check('"' + 'git '.repeat(262000)), tooCostly);
  assert.match(check(glued), tooCostly);
  assert.notEqual(check(': ' + 'git '.repeat(200000) + '; ' + bypass), null);
  // Unbounded, the first of these alone took about 50 seconds.
  assert.ok(Date.now() - started < 10000, `took ${Date.now() - started} ms`);

  assert.equal(check('echo "' + '$()'.repeat(125000) + '"'), null);
  assert.equal(check('git status; '.repeat(80000)), null);
  assert.equal(check(`cat <<EOF > notes.md\n${'run git status before the commit\n'.repeat(31000)}EOF`), null);

  const denied = run({ tool_input: { command: 'git '.repeat(262000) } });
  assert.equal(denied.exitCode, 2);
  assert.match(denied.stderr, /Split the command, or write large content with the Write tool\.$/);
});
