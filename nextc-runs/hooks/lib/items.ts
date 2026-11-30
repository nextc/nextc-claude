// The row's segments for live runs, as items for the kit's fitRow.
import type { RunSource } from '../../types'
import type { Item } from '../kit/row'

export function runItems(runs: readonly RunSource[]): Item[] {
  if (runs.length === 0) return []
  if (runs.length === 1) {
    const r = runs[0]!
    const isWarning = r.state === 'stale' || r.state === 'failed'
    return [{ id: `run-${r.id}`, long: r.segment, short: r.short, isWarning, isRequired: true }]
  }
  const isWarning = runs.some((r) => r.state === 'stale' || r.state === 'failed')
  return [{ id: 'runs', long: `${runs.length} runs live · /nextc-runs`, short: `${runs.length} runs live`, isWarning, isRequired: true }]
}
