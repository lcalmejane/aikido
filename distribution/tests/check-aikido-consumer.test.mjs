import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildDistribution } from '../scripts/build.mjs';
import { checkConsumer } from '../scripts/check-aikido-consumer.mjs';

test('checks a consumer against a validated build and an independent mapping', t => {
  const tmp = mkdtempSync(join(tmpdir(), 'aikido-consumer-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const revision = 'a'.repeat(40);
  buildDistribution({ outDir: join(tmp, 'build'), sourceRevision: revision, version: '1.6.0' });
  const packageRoot = join(tmp, 'build/copilot-vscode');
  const root = join(tmp, 'consumer');
  mkdirSync(join(root, 'copies'), { recursive: true });
  const manifest = JSON.parse(readFileSync(join(packageRoot, 'package-manifest.json')));
  const source = manifest.payloadFiles.find(entry => entry.source === 'LICENSE');
  assert.ok(source);
  cpSync(join(packageRoot, source.packagePath), join(root, 'copies/LICENSE'));
  const mapping = { schemaVersion: 1, files: { 'copies/LICENSE': 'LICENSE' } };
  const provenance = { schemaVersion: 1,
    source: { repository: 'lcalmejane/aikido', package: '@aikido-method/cli', version: '1.6.0', commit: revision },
    files: { 'copies/LICENSE': { path: 'LICENSE', sha256: source.sha256 } } };
  const save = () => {
    writeFileSync(join(root, 'mapping.json'), JSON.stringify(mapping));
    writeFileSync(join(root, 'provenance.json'), JSON.stringify(provenance));
  };
  save();
  const options = { root, packageRoot, version: '1.6.0', mapping: 'mapping.json', provenance: 'provenance.json' };
  assert.equal(checkConsumer(options).files, 1);
  const cli = spawnSync(process.execPath, [
    join(packageRoot, 'scripts/check-aikido-consumer.mjs'), '--root', root, '--package', packageRoot,
    '--version', '1.6.0', '--mapping', 'mapping.json', '--provenance', 'provenance.json',
  ], { encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(JSON.parse(cli.stdout).status, 'ok');
  assert.throws(() => checkConsumer({ ...options, version: '1.5.5' }), /version/);
  provenance.source.commit = 'b'.repeat(40);
  save();
  assert.throws(() => checkConsumer(options), /stale consumer provenance/);
  provenance.source.commit = revision;
  provenance.files['copies/extra'] = { path: 'LICENSE', sha256: source.sha256 };
  save();
  assert.throws(() => checkConsumer(options), /does not match consumer mapping/);
  delete provenance.files['copies/extra'];
  save();
  writeFileSync(join(root, 'copies/LICENSE'), 'modified');
  assert.throws(() => checkConsumer(options), /does not match package/);
  cpSync(join(packageRoot, source.packagePath), join(root, 'copies/LICENSE'));
  mkdirSync(join(root, '.aikido'));
  assert.equal(checkConsumer(options).status, 'ok', 'a 1.6.0 .aikido/ folder is the expected layout');
  rmSync(join(root, '.aikido'), { recursive: true });
  mkdirSync(join(root, 'prompts'));
  assert.throws(() => checkConsumer(options), /Legacy prompts\/ exists/);
  rmSync(join(root, 'prompts'), { recursive: true });
  symlinkSync(join(root, 'copies/LICENSE'), join(root, 'link'));
  mapping.files = { link: 'LICENSE' };
  provenance.files = { link: { path: 'LICENSE', sha256: source.sha256 } };
  save();
  assert.throws(() => checkConsumer(options), /Symlink/);
  mapping.files = { '../outside': 'LICENSE' };
  provenance.files = { '../outside': { path: 'LICENSE', sha256: source.sha256 } };
  save();
  assert.throws(() => checkConsumer(options), /Unsafe consumer path/);
  mapping.files = { 'copies/LICENSE': 'LICENSE' };
  provenance.files = { 'copies/LICENSE': { path: 'LICENSE', sha256: source.sha256 } };
  save();
  writeFileSync(join(packageRoot, source.packagePath), 'tampered package');
  assert.throws(() => checkConsumer(options), /Invalid package/);
});
