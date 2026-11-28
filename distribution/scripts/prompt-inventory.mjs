#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { automationScore } from '../../prompts/hard_points/system/optimize/automation-score.mjs';
import { scorePrompt } from '../../prompts/hard_points/system/optimize/prompt-score.mjs';
import { frontmatterDescription } from '../../prompts/hard_points/system/optimize/markdown.mjs';
import { assertPublicProjectRoot, isPrivateTaskStorePathWithin } from '../../prompts/hard_points/system/structure/scripts/lib/private-task-store.mjs';

const FILE = fileURLToPath(import.meta.url);
const ROOT = resolve(dirname(FILE), '../..');
const SCOPES = ['prompts/hard_points', 'prompts/gen/personas', 'distribution/templates'];
const portable = path => path.split(sep).join('/');
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;

function scan(root, directory) {
  const resolved = realpathSync(directory);
  const rel = relative(root, resolved);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)
      || isPrivateTaskStorePathWithin(root, directory) || lstatSync(directory).isSymbolicLink()) {
    throw new Error(`Unsafe inventory directory: ${portable(relative(root, directory))}`);
  }
  return readdirSync(directory).sort(compare).flatMap(name => {
    const path = join(directory, name);
    if (isPrivateTaskStorePathWithin(root, relative(root, path))) return [];
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) throw new Error(`Symlink in inventory: ${portable(relative(root, path))}`);
    return stat.isDirectory() ? scan(root, path) : stat.isFile() && name.endsWith('.md') ? [path] : [];
  });
}

function links(root, path, text) {
  const found = new Set();
  for (const match of text.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^)]*["'])?\s*\)/g)) {
    const target = match[1].split('#')[0].split('?')[0];
    if (!target || target.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
    const absolute = target.startsWith('/') ? resolve(root, `.${target}`) : resolve(dirname(path), target);
    const rel = relative(root, absolute);
    if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel) || isPrivateTaskStorePathWithin(root, rel)) continue;
    found.add(portable(rel));
  }
  return [...found].sort(compare);
}

export function promptInventory(inputRoot = ROOT) {
  const root = assertPublicProjectRoot(inputRoot);
  const catalogFile = join(root, 'distribution/catalog.json');
  const catalogReal = realpathSync(catalogFile);
  const catalogRel = relative(root, catalogReal);
  if (catalogRel === '..' || catalogRel.startsWith(`..${sep}`) || isAbsolute(catalogRel)
      || isPrivateTaskStorePathWithin(root, catalogReal) || lstatSync(catalogFile).isSymbolicLink()) {
    throw new Error('Unsafe inventory catalog');
  }
  const catalog = JSON.parse(readFileSync(catalogFile, 'utf8'));
  const catalogEntries = [
    ...catalog.commands.map(entry => [entry.source, { kind: 'command', name: entry.name }]),
    ...catalog.agents.map(entry => [entry.source, { kind: 'agent', name: entry.name }]),
    ...catalog.systemSkills.map(entry => [`${entry.source}/SKILL.md`, { kind: 'skill', name: entry.name }]),
  ];
  const types = new Map(catalogEntries);
  if (types.size !== catalogEntries.length) throw new Error('Duplicate catalog prompt source');
  const paths = SCOPES.flatMap(path => scan(root, join(root, path)));
  const entries = paths.map(path => {
    const rel = portable(relative(root, path));
    const bytes = readFileSync(path);
    const text = bytes.toString('utf8');
    const { description, status: descriptionStatus } = frontmatterDescription(text);
    const role = types.get(rel) ?? { kind: rel.startsWith('distribution/templates/') ? 'template'
      : rel.startsWith('prompts/gen/personas/') ? 'persona' : 'hard-point', name: null };
    const automation = automationScore(text);
    return { path: rel, ...role, description, descriptionStatus, bytes: bytes.length, estimatedTokens: Math.ceil(bytes.length / 4),
      sha256: createHash('sha256').update(bytes).digest('hex'),
      automation: { method: automation.method, score: automation.score },
      outgoing: links(root, path, text), incoming: [],
      review: ['semantic-role-inputs-outputs-and-contradictions-not-evaluated'] };
  });
  const byPath = new Map(entries.map(entry => [entry.path, entry]));
  for (const [path] of types) {
    if (!byPath.has(path)) throw new Error(`Catalog prompt missing from inventory: ${path}`);
  }
  for (const entry of entries) {
    for (const path of entry.outgoing) byPath.get(path)?.incoming.push(entry.path);
  }
  for (const entry of entries) entry.incoming.sort(compare);
  return { schemaVersion: 'aikido-prompt-inventory/1', tokenMethod: 'utf8-bytes/4-estimate',
    entries, limitations: ['markdown-links-only', 'semantic-review-and-behavioral-evaluations-not-performed'] };
}

export function writeEvaluationSkeletons(inventory, directory) {
  const prompts = inventory.entries.filter(entry => ['command', 'agent', 'skill'].includes(entry.kind));
  const names = new Set();
  const skeletons = prompts.map(entry => {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(entry.name ?? '')) {
      throw new Error(`Invalid evaluation name: ${entry.name}`);
    }
    const id = `${entry.kind}-${entry.name}`;
    if (names.has(id)) throw new Error(`Duplicate evaluation name: ${id}`);
    names.add(id);
    return { id, schemaVersion: 'aikido-evaluation/1', status: 'draft',
      prompt: { kind: entry.kind, name: entry.name, path: entry.path, sha256: entry.sha256 },
      requests: [], comprehensionQuestions: [] };
  });
  if (!skeletons.length) throw new Error('No catalog prompts to evaluate');
  mkdirSync(directory);
  for (const skeleton of skeletons) {
    writeFileSync(join(directory, `${skeleton.id}.json`), `${JSON.stringify(skeleton, null, 2)}\n`, { flag: 'wx' });
  }
  return { status: 'draft', count: skeletons.length, directory };
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(FILE)) {
  try {
    const args = process.argv.slice(2);
    let root = ROOT, scores = false, evalSkeletons;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--root' && args[i + 1]) root = resolve(args[++i]);
      else if (args[i] === '--scores') scores = true;
      else if (args[i] === '--eval-skeletons' && args[i + 1]) evalSkeletons = resolve(args[++i]);
      else throw new Error('Usage: prompt-inventory.mjs [--root repository] [--scores | --eval-skeletons new-directory]');
    }
    if (scores && evalSkeletons) throw new Error('--scores and --eval-skeletons are mutually exclusive');
    const inventory = promptInventory(root);
    const report = evalSkeletons ? writeEvaluationSkeletons(inventory, evalSkeletons)
      : scores ? { schemaVersion: 'aikido-prompt-scores/1',
      entries: inventory.entries.map(entry => ({ path: entry.path, sha256: entry.sha256,
        score: scorePrompt(readFileSync(join(root, entry.path), 'utf8')) })) } : inventory;
    process.stdout.write(`${JSON.stringify(report)}\n`);
  } catch (error) {
    process.stderr.write(`prompt-inventory: ${error.message}\n`);
    process.exitCode = 1;
  }
}
