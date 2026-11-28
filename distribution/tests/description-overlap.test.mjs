import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { descriptionOverlaps, packageDescriptionOverlaps } from '../scripts/description-overlap.mjs';

test('reports candidate shared words and unparsed descriptions without claiming conflicts', () => {
  const report = descriptionOverlaps([
    { path: 'a', kind: 'skill', description: 'Search project source files', descriptionStatus: 'parsed' },
    { path: 'b', kind: 'command', description: 'Search source files for updates', descriptionStatus: 'parsed' },
    { path: 'c', kind: 'agent', description: null, descriptionStatus: 'multiline-not-parsed' },
    { path: 'd', kind: 'hard-point', description: 'Search source files', descriptionStatus: 'parsed' },
  ]);
  assert.deepEqual(report.candidates, [{ left: 'a', right: 'b', common: ['files', 'search', 'source'] }]);
  assert.deepEqual(report.missing, [{ path: 'c', reason: 'multiline-not-parsed' }]);
  assert.ok(report.limitations.includes('shared-words-do-not-prove-a-semantic-conflict'));
  assert.throws(() => descriptionOverlaps([], 0), /positive integer/);
});

test('checks generated skill descriptions per host and rejects unsafe package files', t => {
  const root = mkdtempSync(join(tmpdir(), 'aikido-overlaps-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const host = join(root, 'host');
  for (const directory of ['skills/one', 'skills/two', 'skills/three']) {
    mkdirSync(join(host, directory), { recursive: true });
  }
  const manifest = { host: 'host', files: [
    { path: 'skills/one/SKILL.md', role: 'system-skill' },
    { path: 'skills/two/SKILL.md', role: 'command' },
    { path: 'skills/three/SKILL.md', role: 'system-skill' },
    { path: 'commands/native.md', role: 'command' },
  ] };
  writeFileSync(join(host, 'package-manifest.json'), JSON.stringify(manifest));
  writeFileSync(join(host, 'skills/one/SKILL.md'), '---\ndescription: Search project source files\n---\n');
  writeFileSync(join(host, 'skills/two/SKILL.md'), '---\ndescription: Search source files for updates\n---\n');
  writeFileSync(join(host, 'skills/three/SKILL.md'), '# No metadata\n');
  const report = packageDescriptionOverlaps(root).host;
  assert.equal(report.skillCount, 3);
  assert.equal(report.candidates.length, 1);
  assert.deepEqual(report.missing, [{ path: 'skills/three/SKILL.md', reason: 'missing' }]);
  symlinkSync(join(host, 'skills/one/SKILL.md'), join(host, 'linked'));
  manifest.files.push({ path: 'linked/SKILL.md', role: 'system-skill' });
  writeFileSync(join(host, 'package-manifest.json'), JSON.stringify(manifest));
  assert.throws(() => packageDescriptionOverlaps(root), /Symlink/);
});
