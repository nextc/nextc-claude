import type { EngineInterface } from 'claude-code'

import { logDebug } from './base'

type $ = EngineInterface

export type Prepared = { isFilled: boolean; text: string }

export async function fillPrompt($: $, text: string, done: string): Promise<Prepared> {
  // The person's own draft is never replaced: a slash command must start the message anyway.
  const box = await $.prompt.read()
  if (box.text.trim() !== '') return { isFilled: false, text: 'The prompt box has a draft, so nothing was put in it. Send or clear the draft, then try again.' }
  const filled = await $.prompt.fill({ text, mode: 'replace' })
  if (filled.isFilled) return { isFilled: true, text: done }
  if (filled.refusal === 'no_composer') return { isFilled: false, text: `There is no prompt box here. To do it yourself, send: ${text}` }
  return { isFilled: false, text: 'The prompt box is not taking text right now (a dialog may be open). Try again once it closes.' }
}

// A button press that fills the prompt box: only a refusal needs words, a filled box speaks for itself.
export async function pressAction($: $, action: () => Promise<Prepared>, plugin: string, fallbackText: string): Promise<void> {
  try {
    const r = await action()
    if (!r.isFilled) $.ui.toast(r.text)
  } catch (err) {
    logDebug($, plugin, 'pressAction', err)
    $.ui.toast(fallbackText)
  }
}

// A plugin's skill may be listed bare or as `<plugin>:<name>`, so both spellings are matched.
export function findCommand(names: readonly string[], wanted: string): string | null {
  return names.find((n) => n === wanted) ?? names.find((n) => n.endsWith(`:${wanted}`)) ?? null
}
