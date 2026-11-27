#!/usr/bin/env node
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertPublicProjectRoot, isPrivateTaskStorePathWithin } from '../structure/scripts/lib/private-task-store.mjs';

const FILE = fileURLToPath(import.meta.url);
const ROOT = resolve(dirname(FILE), '../../../..');
const CONTEXT = ['prompts/hard_points/ai-kido.md', 'AGENTS.md', 'CLAUDE.md',
  'prompts/index.md', 'prompts/gen/learned.md'];
const BYTES_PER_TOKEN = 4;

function readPublic(root, path) {
  if (isAbsolute(path) || path.split(/[\\/]/).includes('..') || isPrivateTaskStorePathWithin(root, path)) {
    throw new Error(`Unsafe or private input: ${path}`);
  }
  const file = resolve(root, path);
  const real = realpathSync(file);
  const rel = relative(root, real);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel) || isPrivateTaskStorePathWithin(root, rel)) {
    throw new Error(`Input escapes root or is private: ${path}`);
  }
  if (!lstatSync(file).isFile()) throw new Error(`Input is not a regular file: ${path}`);
  return readFileSync(file);
}

function measure(root, path, kind, name) {
  const bytes = readPublic(root, path).length;
  const limitBytes = kind === 'command' ? 8192 : kind === 'agent'
    ? (name === 'agent-aikido-explore-bank' ? 10240 : 8192) : null;
  return { path, kind, name, bytes, estimatedTokens: Math.ceil(bytes / BYTES_PER_TOKEN),
    limitBytes, overBudget: limitBytes !== null && bytes > limitBytes };
}

export function tokenBudget(inputRoot = ROOT, packagesDir) {
  const root = assertPublicProjectRoot(inputRoot);
  const catalog = JSON.parse(readPublic(root, 'distribution/catalog.json'));
  const source = [
    ...catalog.commands.map(entry => measure(root, entry.source, 'command', entry.name)),
    ...catalog.agents.map(entry => measure(root, entry.source, 'agent', entry.name)),
    ...catalog.systemSkills.map(entry => measure(root, `${entry.source}/SKILL.md`, 'skill', entry.name)),
  ];
  const context = CONTEXT.map(path => measure(root, path, 'context', path));
  const contextTokens = Math.ceil(context.reduce((sum, item) => sum + item.bytes, 0) / BYTES_PER_TOKEN);
  const packages = {};
  if (packagesDir !== undefined) {
    const dir = assertPublicProjectRoot(packagesDir);
    for (const host of readdirSync(dir).sort()) {
      const packageRoot = join(dir, host);
      const info = lstatSync(packageRoot);
      if (info.isSymbolicLink()) throw new Error(`Symlink in package directory: ${host}`);
      if (!info.isDirectory()) continue;
      const manifestFile = join(packageRoot, 'package-manifest.json');
      if (!existsSync(manifestFile)) throw new Error(`Missing package manifest: ${host}`);
      const manifest = JSON.parse(readPublic(dir, `${host}/package-manifest.json`));
      if (manifest.host !== host || !Array.isArray(manifest.files)) throw new Error(`Invalid package manifest: ${host}`);
      const entries = manifest.files.filter(entry => entry.role === 'command' || entry.role === 'agent'
        || (entry.role === 'system-skill' && entry.path.endsWith('/SKILL.md')));
      const files = entries.map(entry => {
        const name = entry.role === 'agent' && /agent-aikido-explore-bank(?:[./]|$)/.test(entry.path)
          ? 'agent-aikido-explore-bank' : entry.path;
        return measure(dir, `${host}/${entry.path}`, entry.role === 'system-skill' ? 'skill' : entry.role, name);
      });
      packages[host] = { version: manifest.version ?? null, sourceRevision: manifest.sourceRevision ?? null, files };
    }
    if (!Object.keys(packages).length) throw new Error('No package manifests found');
  }
  return { schemaVersion: 'aikido-token-budget/1', method: 'utf8-bytes/4-estimate', source,
    context: { files: context, bytes: context.reduce((sum, item) => sum + item.bytes, 0),
      estimatedTokens: contextTokens, limitTokens: 5000, overBudget: contextTokens > 5000 },
    packages };
}

function main(args) {
  let root = ROOT, packages, check = false, summary = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--root' && args[i + 1]) root = resolve(args[++i]);
    else if (args[i] === '--packages' && args[i + 1]) packages = resolve(args[++i]);
    else if (args[i] === '--check') check = true;
    else if (args[i] === '--summary') summary = true;
    else throw new Error('Usage: token-budget.mjs [--root repository] [--packages directory] [--check] [--summary]');
  }
  const report = tokenBudget(root, packages);
  const exceeded = [...report.source, ...Object.values(report.packages).flatMap(item => item.files)]
    .filter(item => item.overBudget).length
    + Number(report.context.overBudget);
  const output = summary ? { schemaVersion: report.schemaVersion, method: report.method,
    sourceFiles: report.source.length, contextTokens: report.context.estimatedTokens,
    packageCount: Object.keys(report.packages).length, exceeded } : { ...report, exceeded };
  process.stdout.write(`${JSON.stringify(output)}\n`);
  if (check && exceeded) process.exitCode = 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(FILE)) {
  try { main(process.argv.slice(2)); }
  catch (error) {
    process.stderr.write(`token-budget: ${error.message}\n`);
    process.exitCode = 1;
  }
}
