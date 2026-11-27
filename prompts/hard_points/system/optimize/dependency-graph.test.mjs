import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { dependencyGraph } from './dependency-graph.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'aikido-dependencies-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path, text) => {
    const file = join(root, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, text);
  };
  put('distribution/npm/package.json', '{"version":"1.5.5"}');
  return { root, put };
}

test('finds multiline imports, re-exports and incomplete dynamic imports', t => {
  const { root, put } = fixture(t);
  put('prompts/hard_points/system/alpha/SKILL.md',
    '[Beta](../beta/SKILL.md) and agent-aikido-helper');
  put('prompts/hard_points/system/alpha/main.mjs',
    'import {\n  value\n} from "../beta/helper.mjs";\nexport * from "../beta/helper.mjs";\nimport("./runtime.mjs");\n');
  put('prompts/hard_points/system/beta/SKILL.md', 'Beta skill');
  put('prompts/hard_points/system/beta/helper.mjs', 'export const value = 1;\n');
  const graph = dependencyGraph(root);
  assert.deepEqual(graph.skills.alpha.requiredSkills, ['beta']);
  assert.equal(graph.skills.alpha.imports.length, 1);
  assert.deepEqual(graph.skills.alpha.documentationHints.agents, ['agent-aikido-helper']);
  assert.deepEqual(graph.skills.alpha.documentationHints.skills, ['beta']);
  assert.equal(graph.skills.alpha.dynamicImports.length, 1);
  assert.match(graph.skills.alpha.scriptHashes['main.mjs'], /^[0-9a-f]{64}$/);
  assert.deepEqual(graph.unresolved, []);
});

test('reports missing imports and excludes private stores', t => {
  const { root, put } = fixture(t);
  put('prompts/hard_points/system/alpha/main.mjs', 'import "../beta/missing.mjs";\n');
  put('prompts/hard_points/system/.task-store/secret.mjs', 'not valid JS !');
  const graph = dependencyGraph(root);
  assert.deepEqual(graph.unresolved.map(item => item.reason), ['missing']);
  assert.equal(graph.skills['.task-store'], undefined);
});

test('refuses symlinks in the scanned scope', t => {
  const { root, put } = fixture(t);
  put('prompts/hard_points/system/alpha/main.mjs', '');
  symlinkSync(tmpdir(), join(root, 'prompts/hard_points/system/alpha/linked'));
  assert.throws(() => dependencyGraph(root), /Symlink in dependency scope/);
});
