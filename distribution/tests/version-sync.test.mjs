import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { assertVersions, updateCatalog, updateHeader, updateSkillSource, versionSync } from '../scripts/version-sync.mjs';

test('stamps introductory version, separates mode and ignores body examples', () => {
  const input = '# Guide\n\n> **Version**: 1.3.1\u2011LLM | **Usage**: example\n\n## Example\n\n> **Version**: 1.0 | **Date**: YYYY\n';
  const expected = '# Guide\n\n> **Version**: 1.5.5 | **Mode**: LLM | **Usage**: example\n\n## Example\n\n> **Version**: 1.0 | **Date**: YYYY\n';
  assert.equal(updateHeader(input, '1.5.5'), expected);
  assert.equal(updateHeader(expected, '1.5.5'), expected);
});

test('stamps alternate introductory header formats without changing spacing', () => {
  for (const header of ['> Version: 1.0 | Date: 2025', '> **Version** : 2.0 | **Date** : 2025', '**Version**: 1.4.0  ']) {
    const updated = updateHeader(`# Guide\n${header}\n`, '1.5.5');
    assert.equal(updated, `# Guide\n${header.replace(/(?:1\.0|2\.0|1\.4\.0)/, '1.5.5')}\n`);
  }
});

test('stamps metadata lists, tables and YAML without changing examples', () => {
  for (const line of ['- **Version**: 1.0.0', '| **Version** | 1.0.0 |', 'version: "V3.1"']) {
    const input = `# Skill\n\n## Metadata\n${line}\n\n## Instructions\n${line}\n`;
    const result = updateHeader(input, '1.5.5', { skill: true });
    assert.match(result, /1\.5\.5/);
    assert.equal(result.split('## Instructions\n')[1], `${line}\n`);
  }
});

test('does not stamp version examples in fenced blocks or later metadata sections', () => {
  const input = '# Guide\n\n```\n> **Version**: 1.0\n```\n\n## Instructions\n\n## Metadata\n- **Version**: 1.0\n';
  assert.equal(updateHeader(input, '1.5.5', { skill: true }), input);
  assert.throws(() => updateHeader('# Guide\n\n> **Version**: 1.0-LIGHT | **Mode**: STANDARD\n', '1.5.5'), /both a mode suffix/);
});

test('stamps AI-KIDO skill source provenance, preserving non-AI-KIDO sources', () => {
  for (const source of ['AI-KIDO 1.5.0-dev commands foo', 'AI-KIDO system skill maj 1.0.0', 'AI-KIDO system skill tasks']) {
    const input = `---\nname: example\nmetadata:\n  source: ${JSON.stringify(source)}\n---\n`;
    const updated = updateSkillSource(input, '1.5.5');
    assert.match(updated, /1\.5\.5/);
    assert.doesNotMatch(updated, /1\.5\.0-dev|1\.0\.0/);
    assert.equal(updateSkillSource(updated, '1.5.5'), updated);
  }
  const external = '---\nmetadata:\n  source: "other project 1.0.0"\n---\n';
  assert.equal(updateSkillSource(external, '1.5.5'), external);
  assert.throws(() => updateSkillSource('---\nmetadata:\n  source: >\n---\n', '1.5.5'), /Unsupported metadata.source/);
});

test('preserves CRLF line endings in headers and skill frontmatter', () => {
  const input = '---\r\nmetadata:\r\n  source: "AI-KIDO system skill maj 1.0.0"\r\n---\r\n# Skill\r\n\r\n> **Version**: 1.0\r\n';
  const updated = updateSkillSource(updateHeader(input, '1.5.5', { skill: true }), '1.5.5');
  assert.match(updated, /source: "AI-KIDO system skill maj 1\.5\.5"\r\n/);
  assert.match(updated, /\*\*Version\*\*: 1\.5\.5\r\n/);
  assert.doesNotMatch(updated, /(?<!\r)\n/);
});

test('adds and updates the catalog release without changing the catalog layout', () => {
  const input = '{\n  "schemaVersion": 1,\n  "commands": []\n}\n';
  const added = updateCatalog(input, '1.5.5');
  assert.equal(JSON.parse(added).version, '1.5.5');
  assert.equal(updateCatalog(added, '1.5.5'), added);
  assert.equal(JSON.parse(updateCatalog(added, '1.6.0')).version, '1.6.0');
});

test('does not traverse custom private Task Stores inside its scope', () => {
  const root = mkdtempSync(join(tmpdir(), 'aikido-version-private-'));
  try {
    for (const path of ['distribution/npm', 'distribution/templates', '.aikido/hard_points/private']) {
      mkdirSync(join(root, path), { recursive: true });
    }
    writeFileSync(join(root, 'distribution/npm/package.json'), JSON.stringify({ version: '1.5.5', formatVersion: '1.3.1' }));
    writeFileSync(join(root, 'distribution/catalog.json'), '{\n  "schemaVersion": 1,\n  "version": "1.5.5"\n}\n');
    writeFileSync(join(root, 'AGENTS.md'), '# Agents\n');
    writeFileSync(join(root, '.aikido/hard_points/private/store.json'), JSON.stringify({ schemaVersion: 'task-store/1' }));
    writeFileSync(join(root, '.aikido/hard_points/private/card.md'), '# Card\n\n> **Version**: 0.1\n');
    assert.deepEqual(versionSync({ root, write: true }).changed, []);
    assert.match(readFileSync(join(root, '.aikido/hard_points/private/card.md'), 'utf8'), /0\.1/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('check is read-only and write is idempotent', () => {
  const root = mkdtempSync(join(tmpdir(), 'aikido-version-sync-'));
  try {
    for (const path of ['distribution/npm', 'distribution/templates', '.aikido/hard_points']) {
      mkdirSync(join(root, path), { recursive: true });
    }
    writeFileSync(join(root, 'distribution/npm/package.json'), JSON.stringify({ version: '1.5.5', formatVersion: '1.3.1' }));
    writeFileSync(join(root, 'distribution/catalog.json'), '{\n  "schemaVersion": 1,\n  "version": "1.5.5"\n}\n');
    writeFileSync(join(root, 'AGENTS.md'), '# Agents\n\n> **Version**: 1.4 | **Mode**: STANDARD\n');
    const guide = join(root, '.aikido/hard_points/ai-kido.md');
    writeFileSync(guide, '# Guide\n\n> **Version**: 1.3.1-LIGHT | **Usage**: example\n');
    assert.equal(versionSync({ root }).changed.length, 2);
    assert.throws(() => assertVersions(root), /Version synchronization required/);
    assert.match(readFileSync(guide, 'utf8'), /1\.3\.1-LIGHT/);
    assert.equal(versionSync({ root, write: true }).changed.length, 2);
    assert.deepEqual(versionSync({ root }).changed, []);
    assert.doesNotThrow(() => assertVersions(root));
    assert.match(readFileSync(guide, 'utf8'), /1\.5\.5 \| \*\*Mode\*\*: LIGHT/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
