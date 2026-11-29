import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dependencyGraph } from './dependency-graph.mjs';

const SCRIPT = fileURLToPath(new URL('./dependency-graph.mjs', import.meta.url));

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
  put('.aikido/hard_points/system/alpha/SKILL.md',
    '[Beta](../beta/SKILL.md) and agent-aikido-helper');
  put('.aikido/hard_points/system/alpha/main.mjs',
    'import {\n  value\n} from "../beta/helper.mjs";\nexport * from "../beta/helper.mjs";\nimport("./runtime.mjs");\n');
  put('.aikido/hard_points/system/beta/SKILL.md', 'Beta skill');
  put('.aikido/hard_points/system/beta/helper.mjs', 'export const value = 1;\n');
  const graph = dependencyGraph(root);
  assert.deepEqual(graph.skills.alpha.requiredSkills, ['beta']);
  assert.equal(graph.skills.alpha.imports.length, 1);
  assert.deepEqual(graph.skills.alpha.documentationHints.agents, ['agent-aikido-helper']);
  assert.deepEqual(graph.skills.alpha.documentationHints.skills, ['beta']);
  assert.equal(graph.skills.alpha.runtimeSignals.length, 1);
  assert.match(graph.skills.alpha.scriptHashes['main.mjs'], /^[0-9a-f]{64}$/);
  assert.equal(graph.manifestStatus, 'review-required');
  assert.equal(graph.skills.alpha.manifestCandidate.status, 'review-required');
  assert.equal(graph.skills.alpha.manifestCandidate.scope, 'full');
  assert.equal(graph.skills.alpha.manifestCandidate.level, null);
  assert.equal(graph.skills.alpha.manifestCandidate.minCoreVersion, null);
  assert.deepEqual(graph.skills.alpha.manifestCandidate.requiredSkills, ['beta']);
  assert.ok(graph.skills.alpha.manifestCandidate.reviewRequired.some(
    item => item.reason === 'dynamic-import-signal'));
  assert.ok(graph.skills.alpha.manifestCandidate.reviewRequired.some(
    item => item.reason === 'documentation-agent-hint'));
  assert.deepEqual(graph.unresolved, []);
});

test('does not infer dependencies from dynamic calls or ambiguous execution signals', t => {
  const { root, put } = fixture(t);
  put('.aikido/hard_points/system/alpha/SKILL.md', 'Alpha skill');
  put('.aikido/hard_points/system/alpha/main.mjs',
    'const name = "./runtime.mjs";\nawait import(name);\nrequire(name);\nexecFile("node", [name]);\n');
  const graph = dependencyGraph(root);
  const skill = graph.skills.alpha;
  assert.deepEqual(skill.requiredSkills, []);
  assert.deepEqual(skill.imports, []);
  assert.deepEqual(new Set(skill.runtimeSignals.map(item => item.reason)), new Set([
    'dynamic-import-signal', 'commonjs-require-signal', 'script-execution-signal',
  ]));
  assert.equal(skill.manifestCandidate.status, 'review-required');
  assert.deepEqual(skill.manifestCandidate.requiredSkills, []);
});

test('writes a review-required candidate and exits nonzero instead of claiming a complete manifest', t => {
  const { root, put } = fixture(t);
  put('.aikido/hard_points/system/alpha/SKILL.md', 'Alpha skill');
  put('.aikido/hard_points/system/alpha/main.mjs', 'await import(resolveTarget);\n');
  const output = join(root, 'dependencies.json');
  const child = spawnSync(process.execPath, [SCRIPT, '--root', root, '--out', output], {
    encoding: 'utf8',
  });
  assert.equal(child.status, 1, child.stderr);
  assert.equal(JSON.parse(child.stdout).manifestStatus, 'review-required');
  assert.equal(JSON.parse(readFileSync(output, 'utf8')).skills.alpha.manifestCandidate.status,
    'review-required');
});

test('reports missing imports and excludes private stores', t => {
  const { root, put } = fixture(t);
  put('.aikido/hard_points/system/alpha/main.mjs', 'import "../beta/missing.mjs";\n');
  put('.aikido/hard_points/system/.task-store/secret.mjs', 'not valid JS !');
  const graph = dependencyGraph(root);
  assert.deepEqual(graph.unresolved.map(item => item.reason), ['missing']);
  assert.equal(graph.skills['.task-store'], undefined);
});

test('refuses symlinks in the scanned scope', t => {
  const { root, put } = fixture(t);
  put('.aikido/hard_points/system/alpha/main.mjs', '');
  symlinkSync(tmpdir(), join(root, '.aikido/hard_points/system/alpha/linked'));
  assert.throws(() => dependencyGraph(root), /Symlink in dependency scope/);
});
