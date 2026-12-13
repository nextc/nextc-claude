#!/usr/bin/env node
/**
 * Block No-Verify Hook
 *
 * Blocks git commands that skip client-side hooks: --no-verify, `git commit -n`,
 * and a core.hooksPath override (`-c` or `--config-env`). Adapted from the
 * block-no-verify npm package (MIT), which checked `-n` against the whole Bash
 * string, so `git commit ...; grep -n x` was blocked. Here each simple command
 * is checked on its own words.
 *
 * An override is let through only on a read that runs neither a hook nor a
 * program the repository's config names: `git --version`, a `git config` read,
 * `git blame --no-textconv <rev> -- <path>` and a `git log` that prints no
 * patch and checks no signature, with nothing else on the command that this
 * file does not list. Tools that read history from a repository they do not
 * trust switch hooks off this way.
 *
 * Limit: the allowed forms switch off the programs seen to run in a test
 * repository (fsmonitor, a clean filter, textconv, an external diff, the
 * signature check); they were not tested against every program a config can name.
 *
 * Exit codes:
 *   0 = allow
 *   2 = block
 */

'use strict';

const MAX_STDIN = 1024 * 1024;
let raw = '';

const GIT_COMMANDS_WITH_NO_VERIFY = new Set(['commit', 'push', 'merge', 'cherry-pick', 'rebase', 'am']);

// Global git options that take the next word as their value (git --help).
const GIT_VALUE_OPTS = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--exec-path', '--config-env']);

// Short commit options whose value is attached or is the next word (git commit --help).
const COMMIT_VALUE_SHORTS = new Set(['m', 'F', 'C', 'c', 't']);
const COMMIT_ATTACHED_ONLY_SHORTS = new Set(['u', 'S']);

const HOOKS_PATH_REASON = 'Overriding core.hooksPath';
const HOOKS_PATH_HINT =
  ' An override passes only on `git --version`, `git config` with `--get`, `--get-regexp` or `--list`,' +
  ' `git -c core.fsmonitor= ... blame --no-textconv <rev> -- <path>`, or `git -c log.showSignature=false ... log` with no option but `-<n>` and `--format=`,' +
  ' and only beside `--no-pager`, `--attr-source=<tree>` and the settings and variables that block-no-verify.js lists.';

// SECURITY: a git process hands its `-c` settings to every git it starts, so beside a core.hooksPath override only what
// these lists hold passes; a pager, alias or external diff set on the same command could run a commit with hooks off.
// ASSUMPTION: git ignores an alias that hides a built-in command, so `blame`, `log` and `config` are the built-ins.
const OVERRIDE_SAFE_ENV = /^(GIT_DIR|GIT_WORK_TREE|GIT_INDEX_FILE|GIT_NO_LAZY_FETCH)=/;
const OVERRIDE_SAFE_OPTION = /^(--no-pager|--attr-source=.*)$/;
const OVERRIDE_SAFE_SETTINGS = new Map([
  ['core.fsmonitor', /^(false)?$/i],
  ['core.multipackindex', /^false$/i],
  ['core.attributesfile', /^\/dev\/null$/],
  ['log.follow', /^false$/i],
  ['log.showsignature', /^false$/i],
]);
const CONFIG_READ_ACTIONS = new Set(['--get', '--get-regexp', '--list']);
const CONFIG_READ_MODIFIERS = new Set(['--no-includes', '--name-only']);
const BLAME_READ_OPTIONS = new Set(['--no-textconv', '--no-ignore-revs-file']);
// SECURITY: `%G` asks for a signature check, which runs the gpg.program the repository's config names.
const LOG_READ_OPTION = /^(-\d+|-n|--format=(?:(?!%G)[\s\S])*)$/;

/**
 * Splits a shell string into simple commands, each a list of unquoted words.
 * Quoted text is also returned in `nested`, because it may itself be run
 * (sh -c "...", eval "...", "$(...)").
 */
function lex(src) {
  const commands = [];
  const nested = [];
  let words = [];
  let word = null;
  let quoted = '';
  const endWord = () => {
    if (word !== null) words.push(word);
    word = null;
  };
  const endCommand = () => {
    endWord();
    if (words.length) commands.push(words);
    words = [];
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\' && i + 1 < src.length) {
      word = (word ?? '') + src[++i];
    } else if (ch === "'" || ch === '"') {
      const close = src.indexOf(ch, i + 1);
      const end = close === -1 ? src.length : close;
      quoted = src.slice(i + 1, end);
      nested.push(quoted);
      word = (word ?? '') + quoted;
      i = end;
    } else if (ch === '#' && word === null) {
      const nl = src.indexOf('\n', i);
      i = nl === -1 ? src.length : nl - 1;
    } else if (/[;&|\n()`]/.test(ch)) {
      endCommand();
    } else if (/\s/.test(ch)) {
      endWord();
    } else {
      word = (word ?? '') + ch;
    }
  }
  endCommand();
  return { commands, nested };
}

function isGit(word) {
  return /(^|\/)git(\.exe)?$/.test(word);
}

function hooksPathOverride(word) {
  return /^core\.hookspath\s*=/i.test(word);
}

function commitSkipsHooks(args) {
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') return false;
    if (a.startsWith('--') || !a.startsWith('-') || a === '-') continue;
    for (let j = 1; j < a.length; j++) {
      const flag = a[j];
      if (flag === 'n') return true;
      if (COMMIT_ATTACHED_ONLY_SHORTS.has(flag)) break;
      if (COMMIT_VALUE_SHORTS.has(flag)) {
        if (j === a.length - 1) i++;
        break;
      }
    }
  }
  return false;
}

/** The lower-cased name of a listed setting given one of its listed values, or null. */
function safeSettingName(setting) {
  const eq = setting.indexOf('=');
  if (eq === -1) return null;
  const name = setting.slice(0, eq).toLowerCase();
  return OVERRIDE_SAFE_SETTINGS.get(name)?.test(setting.slice(eq + 1)) ? name : null;
}

function configOnlyReads(args) {
  let reads = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('-')) continue;
    if (a === '--file') i++;
    else if (CONFIG_READ_ACTIONS.has(a)) reads = true;
    else if (!a.startsWith('--file=') && !CONFIG_READ_MODIFIERS.has(a)) return false;
  }
  return reads;
}

/** The words git reads as options and revisions: everything before `--`, or all of them when there is none. */
function beforePaths(args) {
  const split = args.indexOf('--');
  return split === -1 ? args : args.slice(0, split);
}

function isOption(word) {
  return word.startsWith('-');
}

// SECURITY: with no revision blame reads the working file through its clean filter, and without
// `--no-textconv` it runs the file's textconv driver; both are programs the repository's config names.
function blameRunsNoProgram(args) {
  const head = beforePaths(args);
  return (
    head.length < args.length &&
    head.includes('--no-textconv') &&
    head.some((a) => !isOption(a)) &&
    head.every((a) => !isOption(a) || BLAME_READ_OPTIONS.has(a))
  );
}

// SECURITY: a patch runs textconv and external-diff programs, so `log` passes only with options that print none.
function logRunsNoProgram(args) {
  return beforePaths(args).every((a) => !isOption(a) || LOG_READ_OPTION.test(a));
}

/** True when the command, with the settings it switches off, runs neither a hook nor a config-named program. */
function isBareRead(sub, args, asksVersion, switchedOff) {
  if (sub === undefined) return asksVersion;
  if (sub === 'config') return configOnlyReads(args);
  if (sub === 'blame') return switchedOff.has('core.fsmonitor') && blameRunsNoProgram(args);
  if (sub === 'log') return switchedOff.has('log.showsignature') && logRunsNoProgram(args);
  return false;
}

/** The `name=value` that `flag value` or the attached form (`-cname=value`, `--config-env=name=VAR`) sets, or null. */
function valueOf(flag, attached, words, i) {
  if (words[i] === flag) return words[i + 1] ?? '';
  return words[i].startsWith(attached) && words[i].length > attached.length ? words[i].slice(attached.length) : null;
}

function checkWords(words) {
  const at = words.findIndex(isGit);
  if (at === -1) return null;
  let i = at + 1;
  let overridden = false;
  let asksVersion = false;
  let onlyListed = words.slice(0, at).every((w) => OVERRIDE_SAFE_ENV.test(w));
  const switchedOff = new Set();
  while (i < words.length && words[i].startsWith('-')) {
    const opt = words[i];
    const setting = opt.startsWith('--') ? null : valueOf('-c', '-c', words, i);
    const fromEnv = valueOf('--config-env', '--config-env=', words, i);
    if (hooksPathOverride(setting ?? fromEnv ?? '')) {
      overridden = true;
    } else if (opt === '--version') {
      asksVersion = true;
    } else if (setting !== null) {
      const name = safeSettingName(setting);
      if (name === null) onlyListed = false;
      else switchedOff.add(name);
    } else if (!OVERRIDE_SAFE_OPTION.test(opt)) {
      onlyListed = false;
    }
    if (fromEnv !== null) onlyListed = false;
    i += GIT_VALUE_OPTS.has(opt) ? 2 : 1;
  }
  const sub = words[i];
  const args = words.slice(i + 1);
  if (overridden && !(onlyListed && isBareRead(sub, args, asksVersion, switchedOff))) return HOOKS_PATH_REASON;
  if (!GIT_COMMANDS_WITH_NO_VERIFY.has(sub)) return null;
  if (args.some((a) => a === '--no-verify')) return `--no-verify with git ${sub}`;
  if (sub === 'commit' && commitSkipsHooks(args)) return '-n (--no-verify) with git commit';
  return null;
}

const MAX_DEPTH = 8;

function check(src, depth = 0) {
  if (depth > MAX_DEPTH) return null;
  const { commands, nested } = lex(src);
  for (const words of commands) {
    const reason = checkWords(words);
    if (reason) return reason;
  }
  // SECURITY: quoted text can be a command (sh -c, eval, "$(...)"), so it is checked too;
  // a commit message that quotes a bypassing git command is blocked as well.
  for (const inner of nested) {
    if (/\bgit\b/.test(inner)) {
      const reason = check(inner, depth + 1);
      if (reason) return reason;
    }
  }
  return null;
}

function parseInput(inputOrRaw) {
  if (typeof inputOrRaw === 'string') {
    try {
      return inputOrRaw.trim() ? JSON.parse(inputOrRaw) : {};
    } catch {
      return {};
    }
  }

  return inputOrRaw && typeof inputOrRaw === 'object' ? inputOrRaw : {};
}

function run(inputOrRaw, options = {}) {
  if (options.truncated) {
    return {
      exitCode: 2,
      stderr: `BLOCKED: Hook input exceeded ${options.maxStdin || MAX_STDIN} bytes. Refusing to check a truncated command.`,
    };
  }

  const input = parseInput(inputOrRaw);
  const command = input?.tool_input?.command;
  if (typeof command !== 'string' || !command) return { exitCode: 0 };

  const reason = check(command);
  if (reason) {
    return {
      exitCode: 2,
      stderr: `BLOCKED: ${reason} is not allowed. Git hooks must not be bypassed.${reason === HOOKS_PATH_REASON ? HOOKS_PATH_HINT : ''}`,
    };
  }

  return { exitCode: 0 };
}

module.exports = { run, check };

if (require.main === module) {
  let truncated = false;
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    if (raw.length < MAX_STDIN) {
      const remaining = MAX_STDIN - raw.length;
      raw += chunk.substring(0, remaining);
      if (chunk.length > remaining) truncated = true;
    } else {
      truncated = true;
    }
  });

  process.stdin.on('end', () => {
    const result = run(raw, { truncated, maxStdin: MAX_STDIN });
    if (result.stderr) process.stderr.write(result.stderr + '\n');
    process.exit(result.exitCode === 2 ? 2 : 0);
  });
}
