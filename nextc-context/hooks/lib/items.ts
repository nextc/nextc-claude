// The row's segments in priority order; the kit's fitRow shortens and drops them to fit a width.
import type { Coach, CoachLevel, Reading } from '../../types'
import type { Item } from '../kit/row'
import { contextLevel, fmtTokens, isCompactionWarning, levelOf, type Thresholds } from './coach'
import { chart, deltaText, iconFor } from './weather'

const LIMIT_LABEL: Record<string, string> = { five_hour: '5h', seven_day: 'wk', spend_limit: 'spend' }
// MAGIC: a rate-limit window is marked from 90% used; the engine's own notices take over at the
// limit, so this is a heads-up in the last tenth only.
export const LIMIT_WARN_PERCENT = 90

export const COMPACT_KEY = 'ctx-compact'
export const FRESH_KEY = 'ctx-fresh'

export function contextItems(coach: Coach, t: Thresholds): Item[] {
  const level: CoachLevel = contextLevel(coach, t)
  const word = level === 'act' ? ' act now' : level === 'heavy' ? ' heavy' : ''
  const items: Item[] = []
  if (coach.percent !== null && coach.tokens !== null) {
    const icon = iconFor(level, coach.percent, t)
    const of = coach.window !== null ? ` of ${fmtTokens(coach.window)}` : ''
    items.push({ id: 'ctx', long: `${icon} ctx ${coach.percent}%${word} (${fmtTokens(coach.tokens)}${of})`, short: `${icon} ctx ${coach.percent}%${word}`, isWarning: level !== 'normal', isRequired: true })
  } else if (coach.tokens !== null) {
    items.push({ id: 'ctx', long: `${iconFor(level, null, t)} ctx ${fmtTokens(coach.tokens)}${word}`, short: null, isWarning: level !== 'normal', isRequired: true })
  } else {
    // A fresh session, or one just compacted: the engine reports no fill until the next response.
    items.push({ id: 'ctx', long: coach.lastTokens !== null ? 'ctx – (until next reply)' : 'ctx –', short: 'ctx –', isWarning: false, isRequired: true })
  }
  const n = coach.compactions
  if (n > 0) items.push({ id: 'compactions', long: `${n} compaction${n === 1 ? '' : 's'}`, short: `${n} cmp`, isWarning: isCompactionWarning(coach, t), isRequired: true, isLongEssential: true })
  if (coach.costUsd !== null) {
    items.push({ id: 'cost', long: `~$${coach.costUsd.toFixed(2)} est`, short: `~$${coach.costUsd.toFixed(2)}`, isWarning: false, isRequired: true })
  }
  return items
}

export function actionItems(level: CoachLevel): Item[] {
  if (level === 'normal') return []
  return [
    { id: 'act-compact', long: 'compact', short: null, isWarning: false, isRequired: false, button: COMPACT_KEY },
    { id: 'act-fresh', long: 'fresh start', short: 'fresh', isWarning: false, isRequired: false, button: FRESH_KEY },
  ]
}

export function trendItems(readings: readonly Reading[]): Item[] {
  const delta = deltaText(readings)
  return delta === null ? [] : [{ id: 'delta', long: delta, short: delta.replace(' last turn', ''), isWarning: false, isRequired: false }]
}

export function limitItems(coach: Coach): Item[] {
  return coach.rateLimits.map((r) => {
    const label = LIMIT_LABEL[r.kind] ?? r.kind.replace(/[^\w-]/g, '').slice(0, 12)
    const pct = Math.round(r.percent)
    return { id: `rl-${label}`, long: `${label} ${pct}%`, short: null, isWarning: pct >= LIMIT_WARN_PERCENT, isRequired: false }
  })
}

export function chartItems(readings: readonly Reading[]): Item[] {
  const bars = chart(readings)
  return bars === '' ? [] : [{ id: 'chart', long: bars, short: null, isWarning: false, isRequired: false }]
}

// Priority: context, compactions, cost; then the buttons, the last-turn change, the limits and the chart.
export function rowItems(coach: Coach, readings: readonly Reading[], t: Thresholds): Item[] {
  return [...contextItems(coach, t), ...actionItems(levelOf(coach, t)), ...trendItems(readings), ...limitItems(coach), ...chartItems(readings)]
}
