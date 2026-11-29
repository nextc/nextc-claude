// Every plugin-qualified name (`nextc-<plugin>:<name>`) that shipped text or docs mention must
// resolve to a real agent or skill, so a removed or renamed one fails here and not at runtime.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// History records names that no longer exist, by design.
const SKIP_FILES = new Set(['CHANGELOG.md', 'RELEASELOG.md']);
const EXTENSIONS = /\.(md|json|mjs|js|ts|tsx|sh)$/;
// A name followed by `-*` or `-{` is a pattern (`nextc-ecc:opensource-*`), not a reference.
const REF = /(subagent_type:\s*["'`]?)?\bnextc-([a-z]+(?:-[a-z]+)*):([a-z0-9]+(?:-[a-z0-9]+)*)(?![-*{\w])/g;

// Tracked and new files, so gitignored scratch (specs/, eval results) is left out.
function files() {
  const out = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' });
  return out.split('\n').filter((rel) => {
    const base = rel.split('/').pop();
    return EXTENSIONS.test(base) && !SKIP_FILES.has(base) && existsSync(join(ROOT, rel));
  });
}

function refs() {
  const found = [];
  for (const file of files()) {
    const text = readFileSync(join(ROOT, file), 'utf8');
    for (const m of text.matchAll(REF)) {
      found.push({ file, plugin: `nextc-${m[2]}`, name: m[3], isSpawn: Boolean(m[1]) });
    }
  }
  return found;
}

test('the scan finds plugin-qualified references', () => {
  assert.ok(refs().length > 10);
});

test('every nextc-<plugin>:<name> resolves to an agent or a skill of that plugin', () => {
  const broken = [];
  for (const r of refs()) {
    const pluginDir = join(ROOT, r.plugin);
    if (!existsSync(join(pluginDir, '.claude-plugin', 'plugin.json'))) {
      broken.push(`${r.file}: ${r.plugin}:${r.name} (no plugin named ${r.plugin})`);
      continue;
    }
    const isAgent = existsSync(join(pluginDir, 'agents', `${r.name}.md`));
    const isSkill = existsSync(join(pluginDir, 'skills', r.name, 'SKILL.md'));
    if (r.isSpawn ? !isAgent : !(isAgent || isSkill)) {
      broken.push(`${r.file}: ${r.plugin}:${r.name}${r.isSpawn ? ' (subagent_type needs an agent file)' : ''}`);
    }
  }
  assert.deepEqual(broken, []);
});
