// Pure logic for the proof tracker: which commands count as a check, whether the code changed
// since the last one, and the "proof" line under an answer.
import type { Proof } from '../../types'

// ─── proof ──────────────────────────────────────────────────────────

export const emptyProof = (): Proof => ({ changed: [], checks: [], unseen: [] })

// MAGIC: the line needs a count and a few names; a refactor's file list stops here.
const CHANGED_MAX = 100
const CHECKS_MAX = 12

// EXTERNAL: the static checks and test runners of the stacks this team uses (Flutter/Dart,
// TypeScript/JS, Go, Rust, Python, Swift, .NET, Gradle) and this repo's own validators.
// SECURITY: each entry gives a fixed label built from the tool and its subcommand. Nothing
// else of the command line is ever shown, because arguments can hold a token.
const END = '(?![\\w:-])'
const CHECKS: [RegExp, (m: RegExpExecArray) => string][] = [
  [new RegExp(`^flutter[ \\t]+(analyze|test)${END}`), (m) => `flutter ${m[1]}`],
  [new RegExp(`^dart[ \\t]+(analyze|test)${END}`), (m) => `dart ${m[1]}`],
  [new RegExp(`^tsc${END}`), () => 'tsc'],
  [new RegExp(`^(npm|pnpm|yarn|bun)[ \\t]+(?:run[ \\t]+)?(test|lint|typecheck|type-check|check|analyze)${END}`), (m) => `${m[1]} ${m[2]}`],
  [new RegExp(`^(vitest|jest|eslint|pytest|mypy|pyright)${END}`), (m) => m[1]!],
  [new RegExp(`^biome[ \\t]+(check|lint)${END}`), (m) => `biome ${m[1]}`],
  [/^prettier[ \t]+(?:\S+[ \t]+)*--check(?![\w-])/, () => 'prettier --check'],
  [new RegExp(`^go[ \\t]+(vet|test)${END}`), (m) => `go ${m[1]}`],
  [new RegExp(`^cargo[ \\t]+(check|test|clippy)${END}`), (m) => `cargo ${m[1]}`],
  [new RegExp(`^ruff[ \\t]+check${END}`), () => 'ruff check'],
  [/^node[ \t]+--test(?![\w-])/, () => 'node --test'],
  [new RegExp(`^(swift|dotnet)[ \\t]+test${END}`), (m) => `${m[1]} test`],
  [new RegExp(`^(?:\\.\\/)?gradlew(?:[ \\t]+\\S+)*?[ \\t]+(?:[\\w-]*:)*(test|lint|check)\\w*${END}`), (m) => `gradlew ${m[1]}`],
  [new RegExp(`^claude[ \\t]+plugin[ \\t]+(test|validate)${END}`), (m) => `claude plugin ${m[1]}`],
  [new RegExp(`^make[ \\t]+(test|lint|check)${END}`), (m) => `make ${m[1]}`],
]
// A segment that asks for help, a version, a watcher or a rewrite is not a check run, and a
// Gradle build that excludes its tests did not run them.
const NOT_A_RUN = /(^|[ \t])(--help|--version|--watch|--fix|--write|-x[ \t]+\w*(test|check|lint)\w*)(?=[ \t=]|$)/
// EXTERNAL: /flutter-visual-proof's render harness (nextc-flutter) lives in tool/visual/ and exits 0
// whatever the layout looks like, so running it proves nothing and is not counted as a check.
const VISUAL_RENDER = /^flutter[ \t]+test[ \t]+(?:\S+[ \t]+)*?\S*tool\/visual\//
const WRAPPERS = /^(?:(?:\w+=\S*|fvm|time|env|npx|bunx|command|bundle[ \t]+exec)[ \t]+)+/

export type Check = { label: string; isTrusted: boolean }

// Quoted text is not a command: a commit message that mentions "npm test" runs nothing.
// Command separators. A lone `&` backgrounds the command before it, so its status is not the check's;
// `&&` stays a separator, and the `&` of `2>&1` or `&>file` is not one.
const SEPARATORS = /(\|\||&&|(?<![>&])&(?![&>])|;|\||\n)/
const unquote = (command: string): string => command.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""')

// The checks a command runs. `isTrusted` says whether the command's own exit status is the
// check's: true only when nothing after the check can replace its status (a pipe, `;`, `||`)
// and nothing before it can skip it (`||`, a pipe). `flutter test | tail` exits 0 on a
// failing test, so its result is not trusted.
export function checksOf(command: unknown, extra: RegExp | null = null): Check[] {
  if (typeof command !== 'string' || command.length > 4000) return []
  const plain = unquote(command)
  const parts = plain.split(SEPARATORS)
  const out: Check[] = []
  for (let i = 0; i < parts.length; i += 2) {
    const seg = parts[i]!.trim().replace(/^[({][ \t]*/, '').replace(WRAPPERS, '')
    if (seg === '' || NOT_A_RUN.test(seg) || VISUAL_RENDER.test(seg)) continue
    const hit = CHECKS.map(([re, label]) => ({ m: re.exec(seg), label })).find((c) => c.m !== null)
    if (hit === undefined) continue
    const label = hit.label(hit.m!)
    if (label === 'tsc' && /[ \t](-w|--watch)(?=[ \t]|$)/.test(seg)) continue
    const before = parts.filter((_, k) => k % 2 === 1 && k < i)
    const after = parts.filter((_, k) => k % 2 === 1 && k > i)
    const isTrusted = before.every((op) => op === '&&' || op === ';' || op === '\n') && after.every((op) => op === '&&')
    if (!out.some((c) => c.label === label)) out.push({ label, isTrusted })
  }
  // A project's own check, named by the verify_commands option: its label is a fixed word.
  if (out.length === 0 && extra !== null && extra.test(plain)) out.push({ label: 'project check', isTrusted: !/[|;]/.test(plain) })
  return out
}

export const checkLabel = (command: unknown, extra: RegExp | null = null): string | null => checksOf(command, extra)[0]?.label ?? null

// Shell commands that change source files without an edit tool: an in-place sed, a formatter
// or fixer that writes, and the git commands that replace the working tree's files.
const SHELL_EDIT = /(^|\|\||&&|;|\||\n)[ \t]*(?:\w+=\S*[ \t]+)*(sed[ \t]+(?:-\w+[ \t]+)*-i|git[ \t]+(?:checkout(?![ \t]+-[bB](?![\w-]))|stash(?![ \t]+(?:list|show)(?![\w-]))|restore|apply|merge|rebase|pull|reset|revert|cherry-pick)(?![\w-])|dart[ \t]+(?:format|fix[ \t]+--apply)|\S+(?:[ \t]+\S+)*[ \t]+(?:--fix|--write)(?![\w-]))/
// A command that only checks or previews (`git apply --check`, `--dry-run`) changes no file.
const NO_EDIT = /(^|[ \t])(--check|--dry-run)(?=[ \t=]|$)/
export const isShellEdit = (command: unknown): boolean =>
  typeof command === 'string' && command.length <= 4000 && unquote(command).split(SEPARATORS).some((seg, i) => i % 2 === 0 && SHELL_EDIT.test(seg) && !NO_EDIT.test(seg))
export const SHELL_EDIT_NAME = '(files changed by a shell command)'

export function extraChecks(option: unknown): RegExp | null {
  if (typeof option !== 'string' || option.trim() === '') return null
  try {
    return new RegExp(option.trim())
  } catch {
    // An option that is not a pattern adds no check; the built-in list still applies.
    return null
  }
}

// An edit after a check makes that check stale: the proof has to be about the code as it is.
export function noteCodeEdit(proof: Proof, name: string): Proof {
  const changed = proof.changed.includes(name) ? proof.changed : [...proof.changed, name].slice(-CHANGED_MAX)
  return { changed, checks: [], unseen: [] }
}

export function noteCheck(proof: Proof, label: string, isOk: boolean, now: number): Proof {
  const checks = [...proof.checks.filter((c) => c.label !== label), { label, isOk, atMs: now }].slice(-CHECKS_MAX)
  return { ...proof, checks }
}

// A check whose result could not be seen (piped, chained with `;`, or run in the background).
export function noteUnseen(proof: Proof, label: string): Proof {
  const unseen = proof.unseen ?? []
  return unseen.includes(label) ? proof : { ...proof, unseen: [...unseen, label].slice(-CHECKS_MAX) }
}

export type ProofState = 'none' | 'verified' | 'failed' | 'unverified'

export function proofState(proof: Proof): ProofState {
  if (proof.checks.some((c) => !c.isOk)) return 'failed'
  if (proof.checks.length > 0) return 'verified'
  return proof.changed.length > 0 ? 'unverified' : 'none'
}

// A turn that ends verified starts the next one clean; anything else carries over.
export function settleProof(proof: Proof): Proof {
  return proofState(proof) === 'verified' ? emptyProof() : { ...proof, isTouched: false }
}

const codeFiles = (n: number) => `${n} code file${n === 1 ? '' : 's'}`
const unseenNote = (proof: Proof): string | null => ((proof.unseen ?? []).length === 0 ? null : `${(proof.unseen ?? []).join(', ')} ran piped, chained or in the background, so the result was not seen`)
const checkList = (proof: Proof) => proof.checks.map((c) => `${c.label} ${c.isOk ? '✓' : '✗'}`).join(' · ')

// The line under an answer. It is built from the commands that actually ran, so it is proof
// the mod saw, not a claim the answer makes.
export function proofLine(proof: Proof): string | null {
  const state = proofState(proof)
  if (state === 'none') return null
  if (state === 'unverified') return `not checked · ${codeFiles(proof.changed.length)} changed, ${unseenNote(proof) ?? 'no check ran after the last edit'}`
  return `${state === 'failed' ? 'check failed' : 'checked'} · ${checkList(proof)}`
}
