import type { EngineInterface } from 'claude-code'

type $ = EngineInterface

// MAGIC: how far up from the session folder the git root is looked for; deeper is not a project.
const GIT_ROOT_LEVELS = 12

const gitRoots = new Map<string, string | null>()

async function hasGitEntry($: $, dir: string): Promise<boolean> {
  try {
    await $.fs.stat(`${dir}/.git`)
    return true
  } catch {
    // Absent is the usual answer for most folders on the way up.
    return false
  }
}

// The folder holding `.git`, looked for from `cwd` upward; null when there is none within reach.
export async function gitRootOf($: $, cwd: string): Promise<string | null> {
  if (gitRoots.has(cwd)) return gitRoots.get(cwd) ?? null
  let dir = cwd.replace(/\/+$/, '')
  let found: string | null = null
  for (let i = 0; i < GIT_ROOT_LEVELS && dir !== ''; i++) {
    if (await hasGitEntry($, dir)) {
      found = dir
      break
    }
    const up = dir.slice(0, dir.lastIndexOf('/'))
    if (up === dir) break
    dir = up
  }
  gitRoots.set(cwd, found)
  return found
}
