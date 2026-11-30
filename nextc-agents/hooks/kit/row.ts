import { truncate } from './base'

export type Item = {
  id: string
  long: string
  short: string | null
  isWarning: boolean
  isRequired: boolean
  /** The long form is wanted before any optional item is added (a short form is a last resort). */
  isLongEssential?: boolean
  /** A Button's key; absent for text. */
  button?: string
}

export type Part = { text: string; isWarning: boolean }
export type FittedRow = { parts: Part[]; buttons: { key: string; label: string }[]; ids: string[] }

const SEP = ' · '

// Terminal cells a text takes: one per code point, none for a variation selector or a zero-width
// joiner (a symbol followed by U+FE0E would otherwise count two and push a part off the row).
function cellsOf(text: string): number {
  let n = 0
  for (const ch of text) if (!/[\uFE00-\uFE0F\u200B-\u200D]/.test(ch)) n += 1
  return n
}

function widthOf(items: readonly Item[], useShort: readonly boolean[]): number {
  let texts = 0
  let total = 0
  items.forEach((it, i) => {
    const label = useShort[i] && it.short !== null ? it.short : it.long
    if (it.button !== undefined) {
      // A terminal Button draws as `[ label ]`, with one space before it.
      total += cellsOf(label) + 5
    } else {
      total += cellsOf(label) + (texts > 0 ? SEP.length : 0)
      texts += 1
    }
  })
  return total
}

// Fits in three passes: required items (at their essential form when it fits), then optional
// items at their short form in priority order, then long forms for whatever room is left.
export function fitRow(items: readonly Item[], width: number): FittedRow {
  const isShortAt = (it: Item) => !(it.isLongEssential === true)
  let kept = items.filter((it) => it.isRequired)
  let short = kept.map(isShortAt)
  // Pass 1: an essential long form gives way, rightmost first, when the required items do not fit.
  for (let i = kept.length - 1; i >= 0 && widthOf(kept, short) > width; i--) short[i] = true
  // Pass 2: optional items join in priority order while they fit at their short form.
  for (const it of items) {
    if (it.isRequired) continue
    const next = items.filter((x) => kept.includes(x) || x === it)
    const nextShort = next.map((x) => (x === it ? true : short[kept.indexOf(x)]!))
    if (widthOf(next, nextShort) <= width) {
      kept = next
      short = nextShort
    }
  }
  // Pass 3: long forms, highest priority first, while there is room.
  for (let i = 0; i < kept.length; i++) {
    if (!short[i] || kept[i]!.short === null) continue
    const tryLong = short.map((s, j) => (j === i ? false : s))
    if (widthOf(kept, tryLong) <= width) short = tryLong
  }
  const parts: Part[] = []
  const buttons: FittedRow['buttons'] = []
  let used = 0
  kept.forEach((it, i) => {
    const label = short[i] && it.short !== null ? it.short : it.long
    if (it.button !== undefined) {
      buttons.push({ key: it.button, label })
      used += cellsOf(label) + 5
    }
  })
  kept.forEach((it, i) => {
    if (it.button !== undefined) return
    const label = short[i] && it.short !== null ? it.short : it.long
    const lead = parts.length > 0 ? SEP : ''
    const room = width - used - lead.length
    if (room <= 0) return
    const text = truncate(label, room)
    used += lead.length + cellsOf(text)
    parts.push({ text: `${lead}${text}`, isWarning: it.isWarning })
  })
  return { parts, buttons, ids: kept.map((it) => it.id) }
}

export function rowText(row: FittedRow): string {
  const text = row.parts.map((p) => p.text).join('')
  const buttons = row.buttons.map((b) => `[ ${b.label} ]`).join(' ')
  return buttons === '' ? text : `${text} ${buttons}`
}
