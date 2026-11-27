import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { promptInventory } from '../scripts/prompt-inventory.mjs';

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
    '---\ndescription: example\n---\n[Two](../two.md)\n[Private](../.task-store/secret.md)\n');
  put('prompts/hard_points/two.md', '# Two\n');
  put('prompts/hard_points/.task-store/secret.md', 'private');
  put('prompts/gen/personas/index.md', '# Personas\n');
  put('distribution/templates/instructions/template.md', '# Template\n');
  const report = promptInventory(root);
  const one = report.entries.find(entry => entry.name === 'one');
  const two = report.entries.find(entry => entry.path === 'prompts/hard_points/two.md');
  assert.equal(one.kind, 'command');
  assert.equal(one.description, 'example');
  assert.deepEqual(one.outgoing, ['prompts/hard_points/two.md']);
  assert.deepEqual(two.incoming, [one.path]);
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
