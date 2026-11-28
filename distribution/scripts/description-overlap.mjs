#!/usr/bin/env node
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promptInventory } from './prompt-inventory.mjs';
import { frontmatterDescription } from '../../prompts/hard_points/system/optimize/markdown.mjs';
import { isSafeRelativePath } from '../lib/lock.mjs';
import { assertPublicProjectRoot, isPrivateTaskStorePathWithin } from '../../prompts/hard_points/system/structure/scripts/lib/private-task-store.mjs';

const FILE = fileURLToPath(import.meta.url);
const ROOT = resolve(dirname(FILE), '../..');
const STOP = new Set(['aikido', 'ai', 'the', 'and', 'for', 'with', 'when', 'from', 'this',
  'that', 'use', 'not', 'only', 'are', 'your', 'you', 'une', 'des', 'les', 'pour', 'dans',
  'avec', 'sur', 'par', 'est', 'qui', 'que', 'ses', 'son']);

function words(description) {
  return new Set((description.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? []).filter(word => word.length > 2 && !STOP.has(word)));
}

export function descriptionOverlaps(entries, minCommon = 3) {
  if (!Number.isInteger(minCommon) || minCommon < 1) throw new Error('minCommon must be a positive integer');
  const prompts = entries.filter(entry => ['skill', 'command', 'agent'].includes(entry.kind));
  const missing = prompts.filter(entry => entry.descriptionStatus !== 'parsed')
    .map(entry => ({ path: entry.path, reason: entry.descriptionStatus }));
  const described = prompts.filter(entry => entry.descriptionStatus === 'parsed')
    .map(entry => ({ path: entry.path, words: words(entry.description) }));
  const candidates = [];
  for (let i = 0; i < described.length; i++) {
    for (let j = i + 1; j < described.length; j++) {
      const common = [...described[i].words].filter(word => described[j].words.has(word)).sort();
      if (common.length >= minCommon) candidates.push({ left: described[i].path, right: described[j].path, common });
    }
  }
  return { schemaVersion: 'aikido-description-overlap/1', method: 'shared-words-review-candidates',
    minCommon, candidates, missing, limitations: ['shared-words-do-not-prove-a-semantic-conflict'] };
}

function packageFile(root, path) {
  if (!isSafeRelativePath(path) || isPrivateTaskStorePathWithin(root, path)) {
    throw new Error(`Unsafe package path: ${path}`);
  }
  let file = root;
  for (const part of path.split('/')) {
    file = join(file, part);
    if (lstatSync(file).isSymbolicLink()) throw new Error(`Symlink in package path: ${path}`);
  }
  if (!lstatSync(file).isFile()) throw new Error(`Not a package file: ${path}`);
  return readFileSync(file, 'utf8');
}

export function packageDescriptionOverlaps(packagesDir, minCommon = 3) {
  const root = assertPublicProjectRoot(packagesDir);
  const reports = {};
  for (const host of readdirSync(root).sort()) {
    const info = lstatSync(join(root, host));
    if (info.isSymbolicLink()) throw new Error(`Symlink in package directory: ${host}`);
    if (!info.isDirectory()) continue;
    const manifest = JSON.parse(packageFile(root, `${host}/package-manifest.json`));
    if (manifest.host !== host || !Array.isArray(manifest.files)) throw new Error(`Invalid package manifest: ${host}`);
    const entries = manifest.files
      .filter(entry => ['command', 'system-skill'].includes(entry.role) && entry.path.endsWith('/SKILL.md'))
      .map(entry => {
        const { description, status } = frontmatterDescription(packageFile(root, `${host}/${entry.path}`));
        return { path: entry.path, kind: 'skill', description, descriptionStatus: status };
      });
    reports[host] = { skillCount: entries.length, ...descriptionOverlaps(entries, minCommon) };
  }
  if (!Object.keys(reports).length) throw new Error('No package manifests found');
  return reports;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(FILE)) {
  try {
    let root = ROOT, packages, minCommon = 3, check = false, summary = false;
    const args = process.argv.slice(2);
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--root' && args[i + 1]) root = resolve(args[++i]);
      else if (args[i] === '--packages' && args[i + 1]) packages = resolve(args[++i]);
      else if (args[i] === '--min-common' && args[i + 1]) minCommon = Number(args[++i]);
      else if (args[i] === '--check') check = true;
      else if (args[i] === '--summary') summary = true;
      else throw new Error('Usage: description-overlap.mjs [--root repository] [--packages directory] [--min-common number] [--check] [--summary]');
    }
    const report = descriptionOverlaps(promptInventory(root).entries, minCommon);
    const packageReports = packages ? packageDescriptionOverlaps(packages, minCommon) : undefined;
    const output = summary ? { schemaVersion: report.schemaVersion, method: report.method,
      minCommon, candidates: report.candidates.length, missing: report.missing.length,
      ...(packageReports ? { packages: Object.fromEntries(Object.entries(packageReports).map(([host, value]) => [
        host, { skills: value.skillCount, candidates: value.candidates.length, missing: value.missing.length },
      ])) } : {}) } : { ...report, ...(packageReports ? { packages: packageReports } : {}) };
    process.stdout.write(`${JSON.stringify(output)}\n`);
    if (check && [report, ...Object.values(packageReports ?? {})]
      .some(value => value.candidates.length || value.missing.length)) process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`description-overlap: ${error.message}\n`);
    process.exitCode = 1;
  }
}
