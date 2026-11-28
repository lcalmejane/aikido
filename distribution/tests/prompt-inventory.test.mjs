import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { promptInventory, writeEvaluationSkeletons } from '../scripts/prompt-inventory.mjs';

test('inventories catalog items, static automation and reciprocal public links', t => {
  const root = mkdtempSync(join(tmpdir(), 'aikido-inventory-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path, text) => {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  };
  put('distribution/catalog.json', JSON.stringify({
    commands: [{ name: 'one', source: 'prompts/hard_points/commands/one.md' }],
    agents: [], systemSkills: [],
  }));
  put('prompts/hard_points/commands/one.md',
    '---\ndescription: example\n---\n[Two](../two.md)\n[Root](</prompts/gen/personas/index.md>)\n'
    + '[Remote](//example.com/path)\n[Private](../.task-store/secret.md)\n'
    + '[Private root](/prompts/hard_points/.task-store/secret.md)\n');
  put('prompts/hard_points/two.md', '# Two\n');
  put('prompts/hard_points/.task-store/secret.md', 'private');
  put('prompts/gen/personas/index.md', '# Personas\n');
  put('distribution/templates/instructions/template.md', '# Template\n');
  const report = promptInventory(root);
  const one = report.entries.find(entry => entry.name === 'one');
  const two = report.entries.find(entry => entry.path === 'prompts/hard_points/two.md');
  assert.equal(one.kind, 'command');
  assert.equal(one.description, 'example');
  assert.deepEqual(one.outgoing, ['prompts/gen/personas/index.md', 'prompts/hard_points/two.md']);
  assert.deepEqual(two.incoming, [one.path]);
  assert.deepEqual(report.entries.find(entry => entry.path === 'prompts/gen/personas/index.md').incoming, [one.path]);
  assert.ok(report.entries.every(entry => !entry.path.includes('.task-store')));
  assert.equal(one.automation.method, 'static');
  assert.ok(report.limitations.includes('semantic-review-and-behavioral-evaluations-not-performed'));
});

test('rejects a scope linked outside the repository', t => {
  const root = mkdtempSync(join(tmpdir(), 'aikido-inventory-link-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'distribution/templates'), { recursive: true });
  mkdirSync(join(root, 'prompts/gen/personas'), { recursive: true });
  writeFileSync(join(root, 'distribution/catalog.json'), '{"commands":[],"agents":[],"systemSkills":[]}');
  symlinkSync(tmpdir(), join(root, 'prompts/hard_points'));
  assert.throws(() => promptInventory(root), /Unsafe inventory directory/);
});

test('rejects catalog entries omitted from the inventory or sharing a source', t => {
  const root = mkdtempSync(join(tmpdir(), 'aikido-inventory-catalog-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const path of ['distribution/templates', 'prompts/gen/personas', 'prompts/hard_points']) {
    mkdirSync(join(root, path), { recursive: true });
  }
  const catalogPath = join(root, 'distribution/catalog.json');
  const entry = { name: 'one', source: 'prompts/hard_points/missing.md' };
  writeFileSync(catalogPath, JSON.stringify({ commands: [entry], agents: [], systemSkills: [] }));
  assert.throws(() => promptInventory(root), /Catalog prompt missing from inventory/);
  writeFileSync(catalogPath, JSON.stringify({ commands: [entry], agents: [entry], systemSkills: [] }));
  assert.throws(() => promptInventory(root), /Duplicate catalog prompt source/);
});

test('writes incomplete evaluation skeletons without overwriting existing files', t => {
  const root = mkdtempSync(join(tmpdir(), 'aikido-evals-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const entry = { kind: 'command', name: 'one', path: 'commands/one.md', sha256: 'abc' };
  const directory = join(root, 'evals');
  assert.equal(writeEvaluationSkeletons({ entries: [entry, { kind: 'persona' }] }, directory).count, 1);
  assert.deepEqual(readdirSync(directory), ['command-one.json']);
  const draft = JSON.parse(readFileSync(join(directory, 'command-one.json'), 'utf8'));
  assert.equal(draft.status, 'draft');
  assert.deepEqual(draft.prompt, entry);
  assert.deepEqual(draft.requests, []);
  assert.deepEqual(draft.comprehensionQuestions, []);
  assert.throws(() => writeEvaluationSkeletons({ entries: [entry] }, directory), /EEXIST/);
  assert.throws(() => writeEvaluationSkeletons({ entries: [entry, entry] }, join(root, 'duplicate')), /Duplicate/);
  assert.throws(() => writeEvaluationSkeletons({ entries: [{ ...entry, name: '../unsafe' }] },
    join(root, 'unsafe')), /Invalid evaluation name/);
});
