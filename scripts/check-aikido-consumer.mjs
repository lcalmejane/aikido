#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isPrivateTaskStorePathWithin, isSafeRelativePath } from '../lib/lock.mjs';
import { validatePackage } from '../lib/package.mjs';
import { LEGACY_AIKIDO_DIR } from '../lib/paths.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const sha = /^[a-f0-9]{64}$/;

function consumerFile(root, path) {
  if (!isSafeRelativePath(path) || isPrivateTaskStorePathWithin(root, path)) {
    throw new Error(`Unsafe consumer path: ${path}`);
  }
  let current = root;
  for (const part of path.split('/')) {
    current = join(current, part);
    if (lstatSync(current).isSymbolicLink()) throw new Error(`Symlink in consumer path: ${path}`);
  }
  if (!lstatSync(current).isFile()) throw new Error(`Not a consumer file: ${path}`);
  return current;
}

export function checkConsumer({ root: inputRoot, packageRoot, version, mapping, provenance }) {
  const root = realpathSync(resolve(inputRoot));
  if (!lstatSync(root).isDirectory()) throw new Error('Consumer root must be a directory');
  if (lstatSync(join(root, LEGACY_AIKIDO_DIR), { throwIfNoEntry: false })) {
    throw new Error(`Legacy ${LEGACY_AIKIDO_DIR}/ exists in consumer root; migrate it to .aikido/`);
  }
  const info = validatePackage(resolve(packageRoot));
  if (typeof version !== 'string' || version !== info.version) throw new Error('Unexpected method version');
  if (!/^[a-f0-9]{40}$/.test(info.sourceRevision)) throw new Error('Package requires a source revision');
  const manifest = JSON.parse(readFileSync(join(resolve(packageRoot), 'package-manifest.json'), 'utf8'));
  const expected = JSON.parse(readFileSync(consumerFile(root, mapping), 'utf8'));
  const recorded = JSON.parse(readFileSync(consumerFile(root, provenance), 'utf8'));
  if (expected.schemaVersion !== 1 || !expected.files || Array.isArray(expected.files)
      || typeof expected.files !== 'object' || !Object.keys(expected.files).length) {
    throw new Error('Invalid consumer mapping');
  }
  if (recorded.schemaVersion !== 1 || recorded.source?.repository !== 'lcalmejane/aikido'
      || recorded.source.package !== '@aikido-method/cli'
      || recorded.source.version !== info.version || recorded.source.commit !== info.sourceRevision
      || !recorded.files || Array.isArray(recorded.files) || typeof recorded.files !== 'object') {
    throw new Error('Invalid or stale consumer provenance');
  }
  const sources = new Map(manifest.payloadFiles.map(entry => [entry.source, entry]));
  const targets = Object.keys(expected.files).sort();
  if (JSON.stringify(targets) !== JSON.stringify(Object.keys(recorded.files).sort())) {
    throw new Error('Provenance does not match consumer mapping');
  }
  for (const target of targets) {
    const source = expected.files[target];
    const entry = sources.get(source);
    const saved = recorded.files[target];
    if (!isSafeRelativePath(source) || !entry || !sha.test(entry.sha256)
        || saved?.path !== source || saved.sha256 !== entry.sha256
        || hash(readFileSync(consumerFile(root, target))) !== entry.sha256) {
      throw new Error(`Consumer copy does not match package: ${target}`);
    }
  }
  return { schemaVersion: 1, status: 'ok', version: info.version,
    sourceRevision: info.sourceRevision, files: targets.length };
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const args = process.argv.slice(2);
    if (args.length !== 10 || args[0] !== '--root' || args[2] !== '--package'
        || args[4] !== '--version' || args[6] !== '--mapping' || args[8] !== '--provenance') {
      throw new Error('Usage: check-aikido-consumer.mjs --root DIR --package DIR --version VERSION --mapping FILE --provenance FILE');
    }
    const result = checkConsumer({ root: args[1], packageRoot: args[3], version: args[5],
      mapping: args[7], provenance: args[9] });
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } catch (error) {
    process.stderr.write(`Consumer check failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}
