// Tool names that write a file's text.
const EDIT_TOOLS = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit']
export const isEditTool = (tool: string): boolean => EDIT_TOOLS.includes(tool)

// The path as the project sees it: below the session folder when it is inside it.
export function projectPath(path: string, cwd: string | null): string {
  if (cwd !== null && cwd !== '' && path.startsWith(`${cwd}/`)) return path.slice(cwd.length + 1)
  return path
}

// Tests exercise critical logic but are not it; a reviewer is not owed for a test file alone.
export const TEST_PATH = /(^|\/)(tests?|__tests__|spec|e2e)\/|[._](test|spec)\.[a-z]+$|_test\.[a-z]+$/i

// Prose, images and lock files cannot hold logic.
export const NOT_CODE = /\.(md|mdx|txt|rst|png|jpe?g|gif|svg|webp|ico|pdf|lock|csv|arb|wav|mp3)$|(^|\/)(CHANGELOG|LICENSE|README)[^/]*$/i
export const isProse = (path: string): boolean => NOT_CODE.test(path)
