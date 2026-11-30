// Copyright 2026 Anthropic PBC
// SPDX-License-Identifier: Apache-2.0
//
// Modified by nextc: adapted from Token Weather (claude-code-playground, commit
// 569c5283d9a0a7ee7938df85bb32e4f48cbb8c86). Rewritten in TypeScript as pure functions; one scale
// instead of two (the icon follows the row's own level); the forecast words, accent colours and
// module-level history are gone (the readings live in $.state). See NOTICE.md.
import type { CoachLevel, Reading } from '../../types'
import { fmtTokens, type Thresholds } from './coach'

const HISTORY = 12
const BARS = '▁▂▃▄▅▆▇█'

// WORKAROUND: terminals that draw U+2600-U+2602 as emoji make them two cells wide and cover the next
// space (seen on screen, 2026-11-30); U+FE0E asks for the one-cell text form.
const TEXT = '\uFE0E'
const CLEAR = `☀${TEXT}`
const CLOUDY = `☁${TEXT}`
const SHOWERS = `☂${TEXT}`
const STORM = `☇${TEXT}`

// Clear below half of the heavy threshold, cloudy up to it, then the row's own words:
// showers at heavy and a storm at act now, so the icon can never disagree with the text.
export function iconFor(level: CoachLevel, percent: number | null, t: Thresholds): string {
  if (level === 'act') return STORM
  if (level === 'heavy') return SHOWERS
  return percent !== null && percent >= t.heavyPercent / 2 ? CLOUDY : CLEAR
}

// The newest 12 readings. The reading taken before any response is 0; it is dropped once a real one arrives.
export function pushReading(readings: readonly Reading[], reading: Reading): Reading[] {
  const kept = reading.tokens > 0 ? readings.filter((r) => r.tokens > 0) : [...readings]
  return [...kept, reading].slice(-HISTORY)
}

// Bars scale to the busiest reading shown, so growth shows at any fill level; one reading draws none.
export function chart(readings: readonly Reading[]): string {
  if (readings.length < 2) return ''
  const top = Math.max(...readings.map((r) => r.tokens), 1)
  return readings.map((r) => BARS[Math.min(BARS.length - 1, Math.floor((r.tokens / top) * (BARS.length - 1)))]).join('')
}

// The change between the last two turn-end readings; nothing to say with fewer than two or no change.
export function deltaText(readings: readonly Reading[]): string | null {
  if (readings.length < 2) return null
  const delta = readings[readings.length - 1]!.tokens - readings[readings.length - 2]!.tokens
  if (delta > 0) return `+${fmtTokens(delta)} last turn`
  if (delta < 0) return `-${fmtTokens(-delta)} last turn`
  return null
}
