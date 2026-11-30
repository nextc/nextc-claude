// The correction detector and the request it turns into: a prompt that reads like a correction is
// offered as a lesson for a few turns.
import { clean } from '../kit/base'

// MAGIC: a correction is offered as a lesson for this many turns, then the offer goes away.
export const LESSON_TURNS = 3

// MAGIC: openings that usually mean "that was wrong, do it this way". It only offers a command,
// so a false match costs nothing; a prompt this long is a new task, not a correction.
const CORRECTION = /^(no[,.! ]|nope\b|wrong\b|not (what|like|that)\b|that'?s (not|wrong)\b|don'?t\b|do not\b|i (said|told you|meant|asked)\b|you (should|shouldn'?t|forgot|missed|didn'?t|ignored)\b|(it |this |that )?should\b|instead\b|actually[, ]|why did you\b|never\b|always\b)/i
// SECURITY: a correction that looks like it carries a credential is not kept in the session's state.
// MAGIC: 24 characters of base64url-ish text is the shortest run kept out; shorter runs are ordinary words and paths.
const SECRET_LIKE = new RegExp(
  [
    'sk-[A-Za-z0-9]', 'sk_(?:live|test)_', 'rk_(?:live|test)_', 'whsec_', 'xox[abprs]-', 'github_pat_', 'gh[opusr]_', 'AIza[0-9A-Za-z_-]', '(?:AKIA|ASIA)[0-9A-Z]',
    '://[^/\\s:]+:[^@\\s]+@', '\\bBearer\\s+\\S',
    'password', 'passwd', 'secret', 'token', 'api[_-]?key',
    '[A-Za-z0-9+/_-]{24,}',
  ].join('|'),
  'i',
)
const CORRECTION_MAX = 400

export function correctionOf(text: unknown): string | null {
  if (typeof text !== 'string') return null
  const t = text.trim()
  // A question is not a correction, apart from "why did you …".
  if (t.endsWith('?') && !/^why did you\b/i.test(t)) return null
  if (t.startsWith('/') || t.length > CORRECTION_MAX || !CORRECTION.test(t) || SECRET_LIKE.test(t)) return null
  return clean(t, CORRECTION_MAX)
}

export function lessonPrompt(correction: string, skill: string | null): string {
  const quoted = correction.replace(/"/g, "'")
  return skill !== null
    ? `/${skill} I corrected you: "${quoted}". Record the lesson where it will load next time.`
    : `I corrected you: "${quoted}". Record this lesson where it will load next time (auto memory, the project's CLAUDE.md, or a rule), say where you put it, and keep it to what would change your behaviour.`
}

export const LESSON_LINE = 'lesson · that read like a correction: /nextc-lesson puts a request to record it in the prompt box'
export const NO_LESSON = 'No correction is waiting. When a prompt reads like one ("no, …", "you should …"), a line under the answer offers /nextc-lesson.'
