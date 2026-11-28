#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isPrivateTaskStorePath, isSafeRelativePath } from '../lib/lock.mjs';
import { PRIVATE_BOUNDARY_RUNTIME, REFERENCE_PAYLOAD, SOURCE_EXPORT_EXTRAS } from './build.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const target = join(root, 'distribution/payload-files.json');

export function payloadManifest() {
  const tracked = execFileSync('git', [
    'ls-files', '-z', '--', 'prompts/hard_points', 'LICENSE', 'TRADEMARK.md',
  ], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  const files = [...new Set([...tracked, ...PRIVATE_BOUNDARY_RUNTIME, ...REFERENCE_PAYLOAD, ...SOURCE_EXPORT_EXTRAS])]
    .filter((path) => !isPrivateTaskStorePath(path)).sort();
  if (files.some((path) => !isSafeRelativePath(path)
      || (!path.startsWith('prompts/hard_points/') && path !== 'LICENSE' && path !== 'TRADEMARK.md'))) {
    throw new Error('Unsafe path in distribution payload manifest');
  }
  const missing = files.find((path) => !existsSync(join(root, path)));
  if (missing) throw new Error(`Missing distribution payload source: ${missing}`);
  return `${JSON.stringify({ schemaVersion: 1, files }, null, 2)}\n`;
}

function isCli() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isCli()) {
  try {
    if (process.argv.length !== 3 || !['--check', '--write'].includes(process.argv[2])) {
      throw new Error('Usage: payload-manifest.mjs --check|--write');
    }
    const expected = payloadManifest();
    if (process.argv[2] === '--write') writeFileSync(target, expected);
    else if (!existsSync(target) || readFileSync(target, 'utf8') !== expected) {
      throw new Error('Payload file manifest is stale; run payload-manifest.mjs --write');
    }
    process.stdout.write(`Payload file manifest ${process.argv[2] === '--write' ? 'updated' : 'verified'}\n`);
  } catch (error) {
    process.stderr.write(`Payload manifest failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}
