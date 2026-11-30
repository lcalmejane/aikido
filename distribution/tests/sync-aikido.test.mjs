import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkRepo, updateRepo } from '../scripts/sync-aikido.mjs';

function repo() {
  const root = mkdtempSync(join(tmpdir(), 'sync-aikido-'));
  const pkg = mkdtempSync(join(tmpdir(), 'sync-aikido-pkg-'));
  mkdirSync(join(root, 'skills/demo'), { recursive: true });
  mkdirSync(join(root, 'scripts'));
  writeFileSync(join(root, 'catalog.json'), JSON.stringify({ schemaVersion: 1, skills: [] }));
  writeFileSync(join(root, 'skills/demo/SKILL.md'), 'Read prompts/gen/concepts/a.md and `.github/prompts/x.prompt.md`.\n');
  writeFileSync(join(root, 'skills/demo/run.mjs'), "const base = 'prompts/hard_points/system';\nconst dir = join('prompts', 'gen');\nconst label = 'prompts';\nconst re = /No prompts\\/gen|\\.github\\/prompts\\//;\n");
  writeFileSync(join(root, 'scripts/validate.mjs'), 'process.exit(0);\n');
  writeFileSync(join(pkg, 'package-manifest.json'), JSON.stringify({ version: '1.6.0' }));
  execFileSync('git', ['init', '-q'], { cwd: root });
  execFileSync('git', ['add', '.'], { cwd: root });
  return { root, pkg, done: () => { rmSync(root, { recursive: true, force: true }); rmSync(pkg, { recursive: true, force: true }); } };
}

test('check reports legacy references and a missing minVersion; update fixes both with the migration rule', () => {
  const { root, pkg, done } = repo();
  try {
    const before = checkRepo(root, pkg);
    assert.equal(before.status, 'failed');
    assert.equal(before.legacyFiles, 2);
    assert.ok(before.problems.some(problem => problem.includes('aikido.minVersion')));
    const after = updateRepo(root, pkg);
    assert.equal(after.status, 'ok', JSON.stringify(after));
    assert.equal(after.rewritten, 2);
    assert.equal(after.minVersion, '1.6.0');
    assert.equal(readFileSync(join(root, 'skills/demo/SKILL.md'), 'utf8'),
      'Read .aikido/gen/concepts/a.md and `.github/prompts/x.prompt.md`.\n', 'host prompt folders are kept');
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(root, 'catalog.json'), 'utf8'))), ['schemaVersion', 'aikido', 'skills']);
    assert.equal(readFileSync(join(root, 'skills/demo/run.mjs'), 'utf8'),
      "const base = '.aikido/hard_points/system';\nconst dir = join('.aikido', 'gen');\nconst label = 'prompts';\nconst re = /No \\.aikido\\/gen|\\.github\\/prompts\\//;\n", 'code path segments and regex sources too, lone words and host folders kept');
    assert.equal(updateRepo(root, pkg).rewritten, 0, 'idempotent');
  } finally { done(); }
});

test('check fails on a minVersion above the package and on a failing repository validation', () => {
  const { root, pkg, done } = repo();
  try {
    updateRepo(root, pkg);
    writeFileSync(join(root, 'catalog.json'), JSON.stringify({ schemaVersion: 1, aikido: { minVersion: '9.0.0' }, skills: [] }));
    writeFileSync(join(root, 'scripts/validate.mjs'), "console.error('bad catalog'); process.exit(1);\n");
    const result = checkRepo(root, pkg);
    assert.equal(result.validate, 'failed');
    assert.ok(result.problems.some(problem => problem.includes('above the package')));
    assert.ok(result.problems.some(problem => problem.includes('bad catalog')));
  } finally { done(); }
});
