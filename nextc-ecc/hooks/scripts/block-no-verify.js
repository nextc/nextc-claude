#!/usr/bin/env node
/**
 * Block No-Verify Hook
 *
 * Blocks git commands that skip client-side hooks: --no-verify, `git commit -n`,
 * a core.hooksPath override (`-c`, `--config-env`, or the GIT_CONFIG_KEY_<n> and
 * GIT_CONFIG_PARAMETERS variables), and a `git config` command that sets or
 * removes core.hooksPath. Adapted from the block-no-verify npm package (MIT),
 * which checked `-n` against the whole Bash string, so `git commit ...; grep -n x`
 * was blocked. Here each simple command is checked on its own words.
 *
 * An override is let through only on the reads a history tool runs with hooks
 * switched off because it does not trust the repository, in the exact shapes
 * listed under "Reads that may carry an override" below. Each shape switches
 * off the config-named programs seen to run in a test repository (fsmonitor, a
 * clean filter, textconv, an external diff, the signature check, a lazy fetch,
 * the pager).
 *
 * Limits. It reads the text of one Bash command, so these are out of its sight:
 * a script file, an edit to a git config file, a git alias, a `git-<command>`
 * binary, a flag that arrives through a variable (`git commit $FLAGS`), and a
 * pager that an earlier command gave a terminal to (`exec >/dev/ptmx` with
 * pager.config set) on an allowed `git config` read.
 *
 * Exit codes:
 *   0 = allow
 *   2 = block
 */

'use strict';

const MAX_STDIN = 1024 * 1024;
let raw = '';

const GIT_COMMANDS_WITH_NO_VERIFY = new Set(['commit', 'push', 'merge', 'pull', 'cherry-pick', 'rebase', 'am']);
// git accepts any unambiguous prefix of a long option; `--no-ver` could also be `--no-verbose`.
const NO_VERIFY = /^--no-veri(fy?)?$/;

// Global git options that take the next word as their value (git --help).
const GIT_VALUE_OPTS = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--exec-path', '--config-env', '--attr-source']);

// Short commit options whose value is attached or is the next word (git commit --help).
const COMMIT_VALUE_SHORTS = new Set(['m', 'F', 'C', 'c', 't']);
const COMMIT_ATTACHED_ONLY_SHORTS = new Set(['u', 'S']);
// `git am -n` is --no-verify; these are the am short options that take no value and may share its cluster.
const AM_NO_VERIFY = /^-[skqu3icm]*n/;

const HOOKS_PATH_REASON = 'Overriding core.hooksPath';
const HOOKS_PATH_HINT =
  ' An override passes only on `git --version`, a `git config --get`/`--get-regexp`/`--list` read, and these two shapes:' +
  ' `GIT_NO_LAZY_FETCH=1 git --no-pager -c core.fsmonitor= -c core.hooksPath=... blame --no-textconv <rev> -- <path>` and' +
  ' `GIT_NO_LAZY_FETCH=1 git --no-pager -c log.showSignature=false -c core.hooksPath=... log [-<n>] --format=<%...> [<rev>] [-- <path>]`,' +
  ' with no redirection but `2>/dev/null`. block-no-verify.js lists what else may sit on the command.';

const CONFIG_WRITE_REASON = 'Changing core.hooksPath with git config';
const CONFIG_WRITE_HINT = ' Reading it is fine. If the project\'s own hook tool needs it set, ask the user to run the command.';
// The only words that may come before the key when `git config` reads core.hooksPath.
const HOOKS_PATH_READ_WORDS = new Set([
  'get', '--get', '--get-all', '--get-regexp', '--local', '--global', '--system', '--worktree',
  '--show-origin', '--show-scope', '--null', '-z', '--name-only', '--includes', '--no-includes',
]);
const SECTION_CHANGE = /^(--)?(remove|rename)-section$/;

const ENV_REASON = 'Setting core.hooksPath through GIT_CONFIG_KEY_<n> or GIT_CONFIG_PARAMETERS';
// SECURITY: git reads these variables as config, so they switch hooks off with no `-c` on the command.
const CONFIG_ENV = /^GIT_CONFIG_(KEY_\d+|PARAMETERS)\+?=/;
const ASSIGNMENT = /^[A-Za-z_]\w*\+?=/;
const ENV_COMMANDS = new Set(['export', 'env', 'declare', 'typeset', 'local', 'readonly', 'sudo']);

const HINTS = new Map([
  [HOOKS_PATH_REASON, HOOKS_PATH_HINT],
  [CONFIG_WRITE_REASON, CONFIG_WRITE_HINT],
]);

// Reads that may carry an override.
// SECURITY: a git process hands its `-c` settings to every git it starts, so beside a core.hooksPath override only what
// these lists hold passes; a pager, alias or external diff set on the same command could run a commit with hooks off.
const OVERRIDE_SAFE_ENV = /^(GIT_DIR|GIT_WORK_TREE|GIT_INDEX_FILE|GIT_NO_LAZY_FETCH)=/;
// SECURITY: without this exact word a missing object makes git fetch it, which runs the transport the config names.
const NO_LAZY_FETCH = 'GIT_NO_LAZY_FETCH=1';
// SECURITY: a revision is one plain name; `^HEAD` or `A..B` alone makes blame read the working file through its clean
// filter, and a word holding `$`, a glob or a brace can turn into an option once the shell expands it.
const PLAIN_REVISION = /^[A-Za-z0-9_][\w./-]*(?:[~^]\d*)*$/;
// Each value switches something off: the fsmonitor program, the multi-pack index, the user-wide attributes file,
// rename following, the signature check. No other value of these settings is listed.
const OVERRIDE_SAFE_SETTINGS = new Map([
  ['core.fsmonitor', /^(false)?$/i],
  ['core.multipackindex', /^false$/i],
  ['core.attributesfile', /^\/dev\/null$/],
  ['log.follow', /^false$/i],
  ['log.showsignature', /^false$/i],
]);
const OVERRIDE_SAFE_REDIRECTION = '2>/dev/null';
const CONFIG_READ_ACTIONS = new Set(['--get', '--get-regexp', '--list']);
const CONFIG_READ_MODIFIERS = new Set(['--no-includes', '--name-only']);
const BLAME_READ_OPTIONS = new Set(['--no-textconv', '--no-ignore-revs-file']);
const LOG_COUNT_OPTION = /^(-\d+|-n\d*)$/;
// SECURITY: a format with no `%` is looked up as a pretty.<name> alias, and `%G` (also `%+G`, `%-G`, `% G`) asks for a
// signature check; either way the config can make git run gpg.program.
const LOG_FORMAT_OPTION = /^--format=(?=[^$`]*%)(?![^$`]*%[-+ ]?G)[^$`]*$/;

// Stands in a word for a `$(...)`, backtick or `<(...)` substitution, whose text is checked as its own command.
const SUBSTITUTION = '$()';
// Commands that run their quoted argument or their here-document as shell code.
const SHELL_RUNNERS = /(^|\/)(sh|bash|zsh|dash|ksh|eval)$/;
const MENTIONS_GIT = /\bgit\b|GIT_CONFIG_/i;

/** The index of the quote that closes the one at `open`, or the end of the text when none does. */
function closingQuote(src, open) {
  const quote = src[open];
  for (let j = open + 1; j < src.length; j++) {
    if (quote === '"' && src[j] === '\\') j++;
    else if (src[j] === quote) return j;
  }
  return src.length;
}

/** The index of the `)` that closes the `(` at `open`, or the end of the text when none does. */
function closingParen(src, open) {
  let depth = 0;
  for (let j = open; j < src.length; j++) {
    const ch = src[j];
    if (ch === '\\') j++;
    else if (ch === "'" || ch === '"') j = closingQuote(src, j);
    else if (ch === '(') depth++;
    else if (ch === ')' && --depth === 0) return j;
  }
  return src.length;
}

function closingBacktick(src, open) {
  for (let j = open + 1; j < src.length; j++) {
    if (src[j] === '\\') j++;
    else if (src[j] === '`') return j;
  }
  return src.length;
}

/** What the shell hands on from between double quotes: `\"`, `\\`, `\$` and `` \` `` lose the backslash, and a backslash-newline vanishes. */
function unescapeDoubleQuoted(text) {
  return text.replace(/\\([\\"$`\n])/g, (_, ch) => (ch === '\n' ? '' : ch));
}

/** The command text of each `$(...)` and backtick pair inside a double-quoted string, which the shell runs. */
function substitutionsIn(text) {
  const bodies = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\') {
      i++;
    } else if (text[i] === '$' && text[i + 1] === '(') {
      const end = closingParen(text, i + 1);
      bodies.push(text.slice(i + 2, end));
      i = end;
    } else if (text[i] === '`') {
      const end = closingBacktick(text, i);
      bodies.push(text.slice(i + 1, end));
      i = end;
    }
  }
  return bodies;
}

/**
 * Splits a shell string into simple commands. Each has its unquoted `words`, its `redirections`
 * (`2>/dev/null`, taken out of the words as the shell does), and `quoted`: the text of its quoted
 * strings and here-documents, which may itself be run (sh -c "...", eval "...", bash <<EOF).
 * `substitutions` holds the text of every `$(...)`, backtick and `<(...)`, which the shell always runs.
 */
function lex(src) {
  const commands = [];
  const substitutions = [];
  const heredocs = [];
  let cmd = { words: [], redirections: [], quoted: [] };
  let word = null;
  let quotedParts = 0;
  let redirect = null;

  const endWord = () => {
    if (word !== null && redirect !== null) {
      cmd.redirections.push(redirect + word);
      if (/^\d*<<-?$/.test(redirect)) heredocs.push({ terminator: word, owner: cmd });
      redirect = null;
    } else if (word !== null) {
      cmd.words.push(word);
      // SECURITY: a word glued from several quoted pieces ('git commit '"'"'-n'"'") is command text none of the pieces shows.
      if (quotedParts > 1) cmd.quoted.push(word);
    }
    word = null;
    quotedParts = 0;
  };
  const endCommand = () => {
    endWord();
    redirect = null;
    if (cmd.words.length) commands.push(cmd);
    cmd = { words: [], redirections: [], quoted: [] };
  };
  // Hands each pending here-document to the command that reads it and returns the index of its last character.
  const skipHeredocs = (newline) => {
    let pos = newline + 1;
    for (const { terminator, owner } of heredocs.splice(0)) {
      const start = pos;
      let bodyEnd = src.length;
      while (pos < src.length) {
        const nl = src.indexOf('\n', pos);
        const lineEnd = nl === -1 ? src.length : nl;
        const isTerminator = src.slice(pos, lineEnd).replace(/^\t+/, '') === terminator;
        if (isTerminator) bodyEnd = pos;
        pos = lineEnd + 1;
        if (isTerminator) break;
      }
      owner.quoted.push(src.slice(start, bodyEnd));
    }
    return pos - 1;
  };

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1];
    if (ch === '\\' && i + 1 < src.length) {
      i++;
      // SECURITY: a backslash-newline joins two lines, so `git \<newline>commit` must read as `git commit`.
      if (src[i] !== '\n') word = (word ?? '') + src[i];
    } else if (ch === "'" || ch === '"') {
      // SECURITY: an escaped quote does not close a double-quoted string; ending it there would hide the words after it.
      const end = closingQuote(src, i);
      const text = src.slice(i + 1, end);
      if (ch === '"') substitutions.push(...substitutionsIn(text));
      const quoted = ch === '"' ? unescapeDoubleQuoted(text) : text;
      cmd.quoted.push(quoted);
      word = (word ?? '') + quoted;
      quotedParts++;
      i = end;
    } else if (ch === '$' && (next === "'" || next === '"')) {
      // `$'...'` and `$"..."` are quoted strings; the `$` is not part of the word.
    } else if ((ch === '$' || ch === '<' || ch === '>') && next === '(') {
      const end = closingParen(src, i + 1);
      substitutions.push(src.slice(i + 2, end));
      word = (word ?? '') + SUBSTITUTION;
      i = end;
    } else if (ch === '`') {
      const end = closingBacktick(src, i);
      substitutions.push(src.slice(i + 1, end));
      word = (word ?? '') + SUBSTITUTION;
      i = end;
    } else if (ch === '<' || ch === '>' || (ch === '&' && next === '>')) {
      // SECURITY: a redirection is not an argument and does not end the command; treating `2>&1` as the end
      // would hide every word after it.
      const fd = word !== null && quotedParts === 0 && /^\d+$/.test(word) ? word : '';
      if (fd) word = null;
      endWord();
      let end = i + 1;
      while (end < src.length && /[<>&|]/.test(src[end])) end++;
      if (src.slice(i, end) === '<<' && src[end] === '-') end++;
      redirect = fd + src.slice(i, end);
      i = end - 1;
    } else if (ch === '#' && word === null) {
      const nl = src.indexOf('\n', i);
      i = nl === -1 ? src.length : nl - 1;
    } else if (ch === '\n') {
      endCommand();
      if (heredocs.length) i = skipHeredocs(i);
    } else if (/[;&|()]/.test(ch)) {
      endCommand();
    } else if (/\s/.test(ch)) {
      endWord();
    } else {
      word = (word ?? '') + ch;
    }
  }
  endCommand();
  return { commands, substitutions };
}

function isGit(word) {
  return /(^|\/)git(\.exe)?$/i.test(word);
}

function isOption(word) {
  return word.startsWith('-');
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

// `--attr-source` only picks the tree attributes are read from; the reads allowed here run none of the drivers they name.
function isAttrSource(opt) {
  return opt.startsWith('--attr-source=') && isPlainRevision(opt.slice('--attr-source='.length));
}

function configOnlyReads(args) {
  let reads = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!isOption(a)) continue;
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

function isPlainRevision(word) {
  return PLAIN_REVISION.test(word) && !word.includes('..');
}

// SECURITY: with no revision blame reads the working file through its clean filter, and without
// `--no-textconv` it runs the file's textconv driver; both are programs the repository's config names.
function blameRunsNoProgram(args) {
  const head = beforePaths(args);
  const revisions = head.filter((a) => !isOption(a));
  return (
    head.length < args.length &&
    head.includes('--no-textconv') &&
    revisions.length === 1 &&
    isPlainRevision(revisions[0]) &&
    head.every((a) => !isOption(a) || BLAME_READ_OPTIONS.has(a))
  );
}

// SECURITY: a patch runs textconv and external-diff programs, so `log` passes only with options that print none.
function logRunsNoProgram(args) {
  const head = beforePaths(args);
  return (
    head.some((a) => LOG_FORMAT_OPTION.test(a)) &&
    head.every((a) => (isOption(a) ? LOG_COUNT_OPTION.test(a) || LOG_FORMAT_OPTION.test(a) : isPlainRevision(a)))
  );
}

/** True when the command, given what it switches off, runs neither a hook nor a config-named program. */
// ASSUMPTION: git ignores an alias that hides a built-in command, so `blame`, `log` and `config` are the built-ins.
function isBareRead(sub, args, off) {
  if (sub === undefined) return off.asksVersion;
  if (sub === 'config') return configOnlyReads(args);
  const guarded = off.lazyFetch && off.pager;
  if (sub === 'blame') return guarded && off.settings.has('core.fsmonitor') && blameRunsNoProgram(args);
  if (sub === 'log') return guarded && off.settings.has('log.showsignature') && logRunsNoProgram(args);
  return false;
}

/** The `name=value` that `flag value` or the attached form (`-cname=value`, `--config-env=name=VAR`) sets, or null. */
function valueOf(flag, attached, words, i) {
  if (words[i] === flag) return words[i + 1] ?? '';
  return words[i].startsWith(attached) && words[i].length > attached.length ? words[i].slice(attached.length) : null;
}

/** True when a `git config` command sets or removes core.hooksPath; a read of it is not a change. */
function configChangesHooksPath(args) {
  if (args.some((a) => SECTION_CHANGE.test(a)) && args.some((a) => /^core$/i.test(a))) return true;
  const at = args.findIndex((a) => /^core\.hookspath$/i.test(a));
  if (at === -1) return false;
  // SECURITY: git stops reading options at the key, so any word after it is the new value, even `--get` or `--global`.
  if (at < args.length - 1) return true;
  for (let i = 0; i < at; i++) {
    const takesFile = args[i] === '--file' || args[i] === '-f';
    if (takesFile) i++;
    else if (!HOOKS_PATH_READ_WORDS.has(args[i]) && !args[i].startsWith('--file=')) return true;
    if (takesFile && i === at) return true;
  }
  return false;
}

/** True when the command sets core.hooksPath through a variable git reads as config. */
function setsHooksPathInEnv(words) {
  let leading = 0;
  while (leading < words.length && ASSIGNMENT.test(words[leading])) leading++;
  const assigned = ENV_COMMANDS.has(words[leading]) ? words : words.slice(0, leading);
  return assigned.some((w) => CONFIG_ENV.test(w) && /core\.hookspath/i.test(w));
}

function checkGitCommand(cmd, at, enforceNewRules) {
  const { words } = cmd;
  const leading = words.slice(0, at);
  let i = at + 1;
  let overridden = false;
  let onlyListed = leading.every((w) => OVERRIDE_SAFE_ENV.test(w)) && cmd.redirections.every((r) => r === OVERRIDE_SAFE_REDIRECTION);
  const off = { asksVersion: false, pager: false, lazyFetch: leading.includes(NO_LAZY_FETCH), settings: new Set() };
  while (i < words.length && isOption(words[i])) {
    const opt = words[i];
    const setting = opt.startsWith('--') ? null : valueOf('-c', '-c', words, i);
    const fromEnv = valueOf('--config-env', '--config-env=', words, i);
    if (hooksPathOverride(setting ?? fromEnv ?? '')) {
      overridden = true;
    } else if (opt === '--version') {
      off.asksVersion = true;
    } else if (opt === '--no-pager') {
      off.pager = true;
    } else if (setting !== null) {
      const name = safeSettingName(setting);
      if (name === null) onlyListed = false;
      else off.settings.add(name);
    } else if (!isAttrSource(opt)) {
      onlyListed = false;
    }
    if (fromEnv !== null) onlyListed = false;
    i += GIT_VALUE_OPTS.has(opt) ? 2 : 1;
  }
  const sub = words[i];
  const args = words.slice(i + 1);
  if (overridden && !(onlyListed && isBareRead(sub, args, off))) return HOOKS_PATH_REASON;
  if (enforceNewRules && sub === 'config' && configChangesHooksPath(args)) return CONFIG_WRITE_REASON;
  if (!GIT_COMMANDS_WITH_NO_VERIFY.has(sub)) return null;
  if (args.some((a) => NO_VERIFY.test(a))) return `--no-verify with git ${sub}`;
  if (sub === 'commit' && commitSkipsHooks(args)) return '-n (--no-verify) with git commit';
  if (sub === 'am' && beforePaths(args).some((a) => AM_NO_VERIFY.test(a))) return '-n (--no-verify) with git am';
  return null;
}

function checkCommand(cmd, enforceNewRules) {
  if (enforceNewRules && setsHooksPathInEnv(cmd.words)) return ENV_REASON;
  // SECURITY: every word that names git is checked, not only the first; an earlier word ending in
  // `/git` (`GIT_DIR=/tmp/git git commit -n`) would otherwise stand in for the command and hide it.
  for (let at = 0; at < cmd.words.length; at++) {
    const reason = isGit(cmd.words[at]) ? checkGitCommand(cmd, at, enforceNewRules) : null;
    if (reason) return reason;
  }
  return null;
}

const MAX_DEPTH = 8;

/**
 * `isCode` is false for text that is only quoted (a commit message, an `echo` or `grep` argument).
 * The config-write and environment rules skip such text, so naming them in a message is not blocked.
 */
function check(src, depth = 0, isCode = true) {
  if (depth > MAX_DEPTH) return null;
  const { commands, substitutions } = lex(src);
  for (const cmd of commands) {
    const reason = checkCommand(cmd, isCode);
    if (reason) return reason;
  }
  // SECURITY: quoted text can be a command (sh -c, eval, "$(...)"), so it is checked too;
  // a commit message that quotes a `--no-verify` or override command is blocked as well.
  for (const cmd of commands) {
    const runsQuoted = isCode && cmd.words.some((w) => SHELL_RUNNERS.test(w));
    for (const text of cmd.quoted) {
      const reason = MENTIONS_GIT.test(text) ? check(text, depth + 1, runsQuoted) : null;
      if (reason) return reason;
    }
  }
  for (const body of substitutions) {
    const reason = MENTIONS_GIT.test(body) ? check(body, depth + 1, isCode) : null;
    if (reason) return reason;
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
      stderr: `BLOCKED: ${reason} is not allowed. Git hooks must not be bypassed.${HINTS.get(reason) ?? ''}`,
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
