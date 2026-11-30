// The seven split mods share helper files by copy (plugins cannot share modules): the copies must stay identical.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MODS = ['nextc-context', 'nextc-agents', 'nextc-runs', 'nextc-board', 'nextc-critical', 'nextc-turn', 'nextc-replay'];
const NAMED = [...MODS, 'nextc-hud'];

const walk = (dir) => {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
};
const pluginDirs = () => fs.readdirSync(ROOT, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name.startsWith('nextc-')).map((e) => e.name);
const kitFiles = () =>
  pluginDirs().flatMap((plugin) => walk(path.join(ROOT, plugin, 'hooks', 'kit')).filter((f) => f.endsWith('.ts')).map((file) => ({ plugin, name: path.basename(file), file })));

test('every kit file is byte-identical across its copies, and each name has at least two', () => {
  const byName = new Map();
  for (const k of kitFiles()) byName.set(k.name, [...(byName.get(k.name) ?? []), k]);
  assert.ok(byName.size >= 5, `expected the kit files, found ${[...byName.keys()].join(', ')}`);
  for (const [name, copies] of byName) {
    assert.ok(copies.length >= 2, `${name} has one copy; a file shared by no one is not kit`);
    const first = fs.readFileSync(copies[0].file);
    for (const c of copies.slice(1)) {
      assert.ok(first.equals(fs.readFileSync(c.file)), `${name} differs between ${copies[0].plugin} and ${c.plugin}`);
    }
  }
});

test('a kit file names no mod', () => {
  for (const k of kitFiles()) {
    const text = fs.readFileSync(k.file, 'utf8');
    for (const name of NAMED) assert.ok(!text.includes(name), `${k.plugin}/hooks/kit/${k.name} names ${name}`);
  }
});

test('no mod file imports from another plugin folder', () => {
  const importPath = /(?:from\s+|import\s*\(\s*|import\s+|require\s*\(\s*)['"]([^'"]+)['"]/g;
  for (const mod of MODS) {
    for (const dir of ['hooks', 'tests']) {
      for (const file of walk(path.join(ROOT, mod, dir)).filter((f) => /\.(ts|tsx|mjs|js)$/.test(f))) {
        const text = fs.readFileSync(file, 'utf8');
        for (const m of text.matchAll(importPath)) {
          if (!m[1].startsWith('.')) continue;
          const target = path.resolve(path.dirname(file), m[1]);
          assert.ok(
            target === path.join(ROOT, mod) || target.startsWith(path.join(ROOT, mod) + path.sep),
            `${path.relative(ROOT, file)} imports ${m[1]}, which leaves ${mod}`,
          );
        }
      }
    }
  }
});

test("every plugin: '<name>' literal in a mod's hooks, types and tests is the mod's own name", () => {
  const literal = /plugin:\s*['"]([^'"]+)['"]/g;
  for (const mod of MODS) {
    for (const dir of ['hooks', 'types', 'tests']) {
      for (const file of walk(path.join(ROOT, mod, dir)).filter((f) => /\.(ts|tsx|mjs|js)$/.test(f))) {
        for (const m of fs.readFileSync(file, 'utf8').matchAll(literal)) {
          // The engine's own provider record in a spawn fixture (`provider: { plugin: 'engine' }`) is not a mod name.
          if (m[1] === 'engine') continue;
          assert.equal(m[1], mod, `${path.relative(ROOT, file)} says plugin: '${m[1]}'`);
        }
      }
    }
  }
});
