import { describe, expect, test } from 'claude-code/testing'

import { addAgent, addSkill, cleanName, emptyUsed, usedLine } from '../hooks/lib/used'

describe('used this turn', () => {
  test('nothing used, no line', () => {
    expect(usedLine(emptyUsed())).toBeNull()
  })

  test('counts repeats and keeps names only', () => {
    let u = emptyUsed()
    u = addSkill(u, 'flutter-l10n-translate')
    u = addAgent(u, { type: 'flutter-l10n-agent', model: 'sonnet', background: false })
    u = addAgent(u, { type: 'code-reviewer', model: 'sonnet', background: false })
    u = addAgent(u, { type: 'code-reviewer', model: 'sonnet', background: false })
    u = addAgent(u, { type: 'Explore', model: undefined, background: true })
    expect(usedLine(u)).toBe('used · skills: flutter-l10n-translate · agents: flutter-l10n-agent (sonnet), code-reviewer ×2 (sonnet), Explore (default, background)')
  })

  test('strips control characters from model-written names', () => {
    expect(cleanName('evil\u001b[31m\nname')).toBe('evil31mname')
    expect(cleanName('   ')).toBeNull()
  })
})
