import type { EngineInterface } from 'claude-code'

type $ = EngineInterface

// Writes to the debug log only (`claude --debug`); never shown to the person. A mod wraps it in
// its own `function debug($, where, err)`: the engine's scan follows `$` only into declared functions.
export function logDebug($: $, plugin: string, where: string, err: unknown): void {
  const detail = err instanceof Error ? `${err.message}\n${err.stack ?? ''}` : String(err)
  $.ui.log(`[${plugin} ${where}] ${detail}`, { to: 'debug' })
}

export async function canDraw($: $): Promise<boolean> {
  return (await $.session.surfaces()).length > 0
}

// MAGIC: one line of model-written text (a task subject, a description) is cut to this many characters.
const TEXT_MAX = 60

// SECURITY: descriptions, task subjects and tool inputs are written by the model, so control
// characters (escape sequences, newlines) are dropped before any of it reaches the screen.
export function clean(raw: unknown, max = TEXT_MAX): string | null {
  if (typeof raw !== 'string') return null
  // eslint-disable-next-line no-control-regex
  const text = raw.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]+/g, ' ').replace(/\s+/g, ' ').trim()
  return text === '' ? null : truncate(text, max)
}

export function truncate(text: string, width: number): string {
  if (width <= 1) return text.slice(0, Math.max(0, width))
  return text.length <= width ? text : `${text.slice(0, width - 1)}…`
}
