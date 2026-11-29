// nextc-unity cannot read nextc-project-kickoff at runtime (plugins share no files), so it keeps its own copy of the
// BuildScript templates. This test fails when the two copies drift.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const unityDir = join(root, 'nextc-unity/skills/unity-build/references/templates');
const kickoffDir = join(root, 'nextc-project-kickoff/references/templates/unity');

test('nextc-unity ships at least BuildScript.cs and its .meta', () => {
  const files = readdirSync(unityDir);
  assert.ok(files.includes('BuildScript.cs'));
  assert.ok(files.includes('BuildScript.cs.meta'));
});

test('every nextc-unity template is byte-equal to the kickoff template', () => {
  for (const name of readdirSync(unityDir)) {
    const other = join(kickoffDir, name);
    assert.ok(existsSync(other), `${name} has no kickoff counterpart`);
    assert.ok(readFileSync(join(unityDir, name)).equals(readFileSync(other)), `${name} differs from the kickoff template`);
  }
});
