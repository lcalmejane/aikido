import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { tokenBudget } from './token-budget.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'aikido-budget-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path, text) => {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  };
  for (const path of ['AGENTS.md', 'CLAUDE.md', 'prompts/index.md', 'prompts/gen/learned.md',
    'prompts/hard_points/ai-kido.md']) put(path, 'test');
  put('distribution/catalog.json', JSON.stringify({
    commands: [{ name: 'one', source: 'commands/one.md' }],
    agents: [{ name: 'agent-aikido-explore-bank', source: 'agents/explore.md' }],
    systemSkills: [{ name: 'one', source: 'skills/one' }],
  }));
  put('commands/one.md', 'a'.repeat(8193));
  put('agents/explore.md', 'a'.repeat(10240));
  put('skills/one/SKILL.md', 'é');
  return { root, put };
}

test('reports byte-exact limits and a labeled estimate', t => {
  const { root } = fixture(t);
  const report = tokenBudget(root);
  assert.equal(report.source[0].overBudget, true);
  assert.equal(report.source[1].overBudget, false);
  assert.equal(report.source[2].bytes, 2);
  assert.equal(report.source[2].estimatedTokens, 1);
  assert.equal(report.context.estimatedTokens, 5);
  const script = fileURLToPath(new URL('./token-budget.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [script, '--root', root, '--check'], { encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.equal(JSON.parse(run.stdout).exceeded, 1);
});

test('reads package manifests and rejects unsafe sources', t => {
  const { root, put } = fixture(t);
  put('packages/host/package-manifest.json', JSON.stringify({
    host: 'host', version: '1.5.4', sourceRevision: 'old-revision', files: [{ path: 'commands/one.md', role: 'command' },
      { path: 'skills/one/SKILL.md', role: 'system-skill' }],
  }));
  put('packages/host/commands/one.md', 'a'.repeat(8192));
  put('packages/host/skills/one/SKILL.md', 'skill');
  const report = tokenBudget(root, join(root, 'packages'));
  assert.equal(report.packages.host.files.length, 2);
  assert.equal(report.packages.host.version, '1.5.4');
  assert.equal(report.packages.host.files[0].overBudget, false);
  put('distribution/catalog.json', JSON.stringify({
    commands: [{ name: 'bad', source: '../secret' }], agents: [], systemSkills: [],
  }));
  assert.throws(() => tokenBudget(root), /Unsafe or private input/);
});

test('reports unsplit agent configurations rather than treating them as measured', t => {
  const { root, put } = fixture(t);
  put('commands/one.md', 'a'.repeat(8192));
  put('packages/host/package-manifest.json', JSON.stringify({
    host: 'host', files: [{ path: '.roomodes', role: 'agent-configuration' }],
  }));
  put('packages/host/.roomodes', 'customModes: []');
  const report = tokenBudget(root, join(root, 'packages'));
  assert.deepEqual(report.packages.host.unmeasured, [
    { path: '.roomodes', reason: 'agent-configuration-not-split' },
    { path: null, reason: 'installed-project-context-not-measured' },
  ]);
  const script = fileURLToPath(new URL('./token-budget.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [
    script, '--root', root, '--packages', join(root, 'packages'), '--check', '--summary',
  ], { encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.equal(JSON.parse(run.stdout).unmeasured, 2);
  assert.equal(JSON.parse(run.stdout).exceeded, 0);
});

test('measures each generated roomodes agent independently', t => {
  const { root, put } = fixture(t);
  put('packages/host/package-manifest.json', JSON.stringify({
    host: 'host', agentCount: 2, files: [{ path: '.roomodes', role: 'agent-configuration' }],
  }));
  put('packages/host/.roomodes', 'customModes:\n  - slug: agent-one\n    roleDefinition: |\n'
    + `      ${'a'.repeat(8192)}\n  - slug: agent-aikido-explore-bank\n    roleDefinition: |\n      small\n`);
  const report = tokenBudget(root, join(root, 'packages')).packages.host;
  assert.deepEqual(report.unmeasured, [{ path: null, reason: 'installed-project-context-not-measured' }]);
  assert.deepEqual(report.files.map(item => [item.name, item.overBudget]), [
    ['agent-one', true], ['agent-aikido-explore-bank', false],
  ]);
});

test('measures installed sample context per package and fails on over-budget context', t => {
  const { root, put } = fixture(t);
  put('commands/one.md', 'a'.repeat(8192));
  put('packages/host/package-manifest.json', JSON.stringify({ host: 'host', files: [] }));
  for (const path of ['AGENTS.md', 'prompts/index.md', 'prompts/gen/learned.md', 'prompts/hard_points/ai-kido.md']) {
    put(`samples/host/${path}`, path === 'AGENTS.md' ? 'a'.repeat(20000) : 'one');
  }
  const report = tokenBudget(root, join(root, 'packages'), join(root, 'samples')).packages.host;
  assert.deepEqual(report.unmeasured, []);
  assert.equal(report.context.method, 'sample-project-files-not-host-trace');
  assert.equal(report.context.overBudget, true);
  const script = fileURLToPath(new URL('./token-budget.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [
    script, '--root', root, '--packages', join(root, 'packages'), '--projects', join(root, 'samples'), '--check',
  ], { encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.equal(JSON.parse(run.stdout).exceeded, 1);
  assert.throws(() => tokenBudget(root, undefined, join(root, 'samples')), /require packages/);
});
