import { describe, expect, test } from 'claude-code/testing'

import {
  DEFAULT_THRESHOLDS as T,
  applyCompactEvent,
  applyMeasure,
  compactFocus,
  emptyCoach,
  isActCrossing,
  levelOf,
  markActCrossed,
  thresholdsOf,
  type Measurement,
} from '../hooks/lib/coach'
import { actionItems, rowItems } from '../hooks/lib/items'
import { fitRow, rowText } from '../hooks/kit/row'
import { findCommand } from '../hooks/kit/prompt'
import { chart, deltaText, iconFor, pushReading } from '../hooks/lib/weather'
import type { Coach, Reading } from '../types'

const measure = (tokens: number | undefined, over: Partial<Measurement> = {}): Measurement => ({
  sessionId: 's1', tokens, window: 200_000, percent: tokens === undefined ? undefined : Math.round((tokens / 200_000) * 100), costUsd: 3.1, rateLimits: [], ...over,
})

describe('thresholds', () => {
  test('defaults, clamping and a swapped pair', () => {
    expect(thresholdsOf({})).toEqual(T)
    expect(thresholdsOf({ heavy_percent: 0, act_percent: 500, heavy_tokens: -5 })).toEqual({ ...T, heavyPercent: 1, actPercent: 100, heavyTokens: 0 })
    expect(thresholdsOf({ heavy_percent: 90, act_percent: 60 })).toMatchObject({ heavyPercent: 60, actPercent: 90 })
    expect(thresholdsOf({ heavy_percent: 'x', act_percent: null })).toEqual(T)
  })

  test('the compaction limit is a constant, not an option', () => {
    expect(thresholdsOf({ act_compactions: 1 }).actCompactions).toBe(3)
  })
})

describe('compaction count', () => {
  test('a sharp token drop counts once; a small dip does not', () => {
    let c = applyMeasure(emptyCoach(), measure(160_000))
    c = applyMeasure(c, measure(150_000))
    expect(c.compactions).toBe(0)
    c = applyMeasure(c, measure(30_000))
    expect(c.compactions).toBe(1)
    c = applyMeasure(c, measure(35_000))
    expect(c.compactions).toBe(1)
  })

  test('a reading with no tokens (just compacted) keeps the last count for the next comparison', () => {
    let c = applyMeasure(emptyCoach(), measure(160_000))
    c = applyMeasure(c, measure(undefined))
    expect(c.tokens).toBeNull()
    expect(c.lastTokens).toBe(160_000)
    c = applyMeasure(c, measure(30_000))
    expect(c.compactions).toBe(1)
  })

  test('the event and the drop that follows count once', () => {
    let c = applyMeasure(emptyCoach(), measure(160_000))
    c = applyCompactEvent(c)
    expect(c.compactions).toBe(1)
    c = applyMeasure(c, measure(30_000))
    expect(c.compactions).toBe(1)
  })

  test('the event replaces the reading: the size after the compaction when given, else none', () => {
    const c = applyMeasure(emptyCoach(), measure(160_000))
    expect(applyCompactEvent(c, 12_000)).toMatchObject({ tokens: 12_000, percent: 6, compactions: 1 })
    expect(applyCompactEvent(c)).toMatchObject({ tokens: null, percent: null, compactions: 1 })
  })

  test('once the event is seen, drops alone never count (a /rewind is not a compaction)', () => {
    let c = applyCompactEvent(applyMeasure(emptyCoach(), measure(160_000)), 40_000)
    c = applyMeasure(c, measure(45_000))
    c = applyMeasure(c, measure(10_000))
    expect(c.compactions).toBe(1)
  })

  test('another session id starts from zero', () => {
    let c = applyMeasure(emptyCoach(), measure(160_000))
    c = applyCompactEvent(c)
    c = applyMeasure(c, measure(5_000, { sessionId: 's2' }))
    expect(c.compactions).toBe(0)
    expect(c.crossed).toEqual([])
  })
})

describe('levels and the act-now crossing', () => {
  const at = (tokens: number, window = 200_000): Coach => applyMeasure(emptyCoach(), measure(tokens, { window, percent: Math.round((tokens / window) * 100) }))

  test('normal, heavy, act now', () => {
    expect(levelOf(at(60_000), T)).toBe('normal')
    expect(levelOf(at(100_000), T)).toBe('heavy')
    expect(levelOf(at(170_000), T)).toBe('act')
    expect(levelOf({ ...at(10_000), compactions: 3 }, T)).toBe('act')
  })

  test('a 1M window is heavy from 200k tokens though only at 21%', () => {
    expect(levelOf(at(210_000, 1_000_000), T)).toBe('heavy')
    expect(levelOf(at(210_000, 1_000_000), { ...T, heavyTokens: 0 })).toBe('normal')
  })

  test('act now is a crossing once; heavy and the compaction count are not', () => {
    expect(isActCrossing(at(100_000), T)).toBe(false)
    expect(isActCrossing({ ...at(10_000), compactions: 3 }, T)).toBe(false)
    const act = at(170_000)
    expect(isActCrossing(act, T)).toBe(true)
    const marked = markActCrossed(act)
    expect(isActCrossing(marked, T)).toBe(false)
    expect(markActCrossed(marked)).toBe(marked)
  })
})

describe('actions', () => {
  test('the compact focus names what to keep and takes no run', () => {
    expect(compactFocus()).toMatch(/^\/compact Keep: the current task/)
    expect(compactFocus()).toContain('in-flight work (background commands, agents) and the next step')
  })

  test('a plugin skill is found bare or namespaced', () => {
    expect(findCommand(['config', 'nextc-ecc:strategic-compact'], 'strategic-compact')).toBe('nextc-ecc:strategic-compact')
    expect(findCommand(['session-handoff'], 'session-handoff')).toBe('session-handoff')
    expect(findCommand(['compact'], 'strategic-compact')).toBeNull()
  })

  test('the two buttons appear only when the level is not normal', () => {
    expect(actionItems('normal')).toEqual([])
    expect(actionItems('heavy').map((i) => i.button)).toEqual(['ctx-compact', 'ctx-fresh'])
  })
})

// ─── the row ─────────────────────────────────────────────────────────

const RL = [{ kind: 'five_hour', percentUsed: 23 }, { kind: 'seven_day', percentUsed: 41 }]
const coachAt = (tokens: number, pct: number, compactions = 0): Coach => ({
  ...applyMeasure(emptyCoach('s'), { sessionId: 's', tokens, window: 200_000, percent: pct, costUsd: 3.1, rateLimits: RL }),
  compactions,
})
const READINGS: Reading[] = [40_000, 52_000, 46_000].map((tokens) => ({ tokens, percent: null }))

// Columns are the terminal's; the band's body is five narrower (the engine's [-] mark).
const row = (c: Coach, readings: Reading[], columns: number): string => rowText(fitRow(rowItems(c, readings, T), columns - 5))

describe('the row at each width', () => {
  const normal = coachAt(46_000, 23)
  const heavy = coachAt(104_000, 52, 1)
  const act = coachAt(166_000, 83, 3)

  test('normal: the sun, no compaction count at zero, then limits', () => {
    expect(row(normal, [], 60)).toBe('☀︎ ctx 23% (46k of 200k) · ~$3.10 est · 5h 23% · wk 41%')
    expect(row(normal, [], 40)).toBe('☀︎ ctx 23% · ~$3.10 est · 5h 23%')
    expect(row(normal, [], 120)).toBe('☀︎ ctx 23% (46k of 200k) · ~$3.10 est · 5h 23% · wk 41%')
  })

  test('with readings: the last-turn change and the chart join after the limits', () => {
    expect(row(normal, READINGS, 120)).toBe('☀︎ ctx 23% (46k of 200k) · ~$3.10 est · -6k last turn · 5h 23% · wk 41% · ▆█▇')
    expect(row(normal, READINGS, 50)).toBe('☀︎ ctx 23% · ~$3.10 · -6k · 5h 23% · wk 41%')
  })

  test('heavy', () => {
    expect(row(heavy, [], 60)).toBe('☂︎ ctx 52% heavy · 1 compaction · ~$3.10 est [ compact ]')
    expect(row(heavy, [], 120)).toBe('☂︎ ctx 52% heavy (104k of 200k) · 1 compaction · ~$3.10 est · 5h 23% · wk 41% [ compact ] [ fresh start ]')
  })

  test('act now', () => {
    expect(row(act, [], 120)).toBe('☇︎ ctx 83% act now (166k of 200k) · 3 compactions · ~$3.10 est · 5h 23% · wk 41% [ compact ] [ fresh start ]')
  })

  test('never wider than the band body, from 20 to 200 columns', () => {
    for (const c of [normal, heavy, act]) {
      for (let body = 20; body <= 200; body += 3) {
        // Cells, not string length: the icon's text-presentation selector (U+FE0E) takes no cell.
        expect([...rowText(fitRow(rowItems(c, READINGS, T), body))].filter((ch) => ch !== '\uFE0E').length).toBeLessThanOrEqual(body)
      }
    }
  })

  test('before the first reply, and right after a compaction', () => {
    expect(rowText(fitRow(rowItems(emptyCoach(), [], T), 75))).toBe('ctx –')
    const compacted = { ...coachAt(46_000, 23), tokens: null, percent: null, compactions: 1 }
    expect(rowText(fitRow(rowItems(compacted, [], T), 75))).toBe('ctx – (until next reply) · 1 compaction · ~$3.10 est · 5h 23% · wk 41%')
  })
})

describe('weather', () => {
  test('the icon follows the row level, with the sun below half of heavy', () => {
    expect(iconFor('normal', 10, T)).toBe('☀︎')
    expect(iconFor('normal', 24, T)).toBe('☀︎')
    expect(iconFor('normal', 25, T)).toBe('☁︎')
    expect(iconFor('normal', null, T)).toBe('☀︎')
    expect(iconFor('heavy', 21, T)).toBe('☂︎')
    expect(iconFor('act', 90, T)).toBe('☇︎')
  })

  test('the chart scales to the busiest reading and needs two', () => {
    expect(chart([{ tokens: 5, percent: null }])).toBe('')
    expect(chart([{ tokens: 10, percent: null }, { tokens: 80, percent: null }, { tokens: 40, percent: null }])).toBe('▁█▄')
  })

  test('the delta is the change of the last two readings; none for one reading or no change', () => {
    expect(deltaText([{ tokens: 5, percent: null }])).toBeNull()
    expect(deltaText([{ tokens: 40_000, percent: null }, { tokens: 52_000, percent: null }])).toBe('+12k last turn')
    expect(deltaText([{ tokens: 52_000, percent: null }, { tokens: 40_000, percent: null }])).toBe('-12k last turn')
    expect(deltaText([{ tokens: 4, percent: null }, { tokens: 4, percent: null }])).toBeNull()
  })

  test('history keeps the newest 12 and drops the zero reading once a real one arrives', () => {
    let readings: Reading[] = []
    for (let i = 1; i <= 15; i++) readings = pushReading(readings, { tokens: i * 1000, percent: null })
    expect(readings).toHaveLength(12)
    expect(readings[0]!.tokens).toBe(4000)
    expect(readings[11]!.tokens).toBe(15_000)
    const seeded = pushReading([], { tokens: 0, percent: null })
    expect(pushReading(seeded, { tokens: 9000, percent: null })).toEqual([{ tokens: 9000, percent: null }])
  })

  test('pushReading does not change its input', () => {
    const before: Reading[] = [{ tokens: 1, percent: null }]
    pushReading(before, { tokens: 2, percent: null })
    expect(before).toEqual([{ tokens: 1, percent: null }])
  })
})
