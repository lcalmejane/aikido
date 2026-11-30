#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertPublicProjectRoot, isPrivateTaskStorePathWithin } from './_shared/structure/scripts/lib/private-task-store.mjs';

const FILE = fileURLToPath(import.meta.url);
const REPO = resolve(dirname(FILE), '../../../..');
const SYSTEM = '.aikido/hard_points/system';
const sorted = values => [...values].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
const portable = path => path.split(sep).join('/');
const hash = data => createHash('sha256').update(data).digest('hex');
const inside = (root, path) => {
  const rel = relative(root, path);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
};

function filesUnder(root, directory) {
  return sorted(readdirSync(directory)).flatMap(name => {
    const path = join(directory, name);
    if (isPrivateTaskStorePathWithin(root, relative(root, path))) return [];
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) throw new Error(`Symlink in dependency scope: ${portable(relative(root, path))}`);
    if (stat.isDirectory()) return filesUnder(root, path);
    return stat.isFile() && (name === 'SKILL.md' || (name.endsWith('.mjs') && !name.endsWith('.test.mjs'))) ? [path] : [];
  });
}

function parseImports(files) {
  const child = spawnSync(process.execPath, [
    '--experimental-vm-modules', '--disable-warning=ExperimentalWarning', FILE, '--parse-imports',
  ], { input: JSON.stringify(files), encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (child.error) throw child.error;
  if (child.status !== 0) throw new Error(`JavaScript import parser failed: ${child.stderr.trim()}`);
  return JSON.parse(child.stdout);
}

function scanHints(text) {
  const skills = new Set(), agents = new Set();
  for (const match of text.matchAll(/\]\((?:<)?(?:\.\.\/)+([a-z0-9_-]+)\/SKILL\.md(?:[)#>])/gi)) skills.add(match[1]);
  for (const match of text.matchAll(/\bagent-aikido-[a-z0-9-]+\b/gi)) agents.add(match[0]);
  return { skills: sorted(skills), agents: sorted(agents) };
}

function runtimeSignals(text, from) {
  const patterns = [
    ['dynamic-import-signal', /\bimport\s*\(/g],
    ['commonjs-require-signal', /\brequire\s*\(/g],
    ['runtime-evaluation-signal', /\b(?:eval\s*\(|new\s+Function\s*\()/g],
    ['script-execution-signal', /\b(?:spawn|spawnSync|exec|execFile|execSync|execFileSync|fork)\s*\(/g],
  ];
  return patterns.flatMap(([reason, pattern]) => [...text.matchAll(pattern)].map(match => ({
    path: from,
    line: text.slice(0, match.index).split('\n').length,
    reason,
  })));
}

export function dependencyGraph(inputRoot = REPO) {
  const root = assertPublicProjectRoot(inputRoot);
  const system = resolve(root, SYSTEM);
  if (!inside(root, realpathSync(system)) || lstatSync(system).isSymbolicLink()
      || isPrivateTaskStorePathWithin(root, SYSTEM)) {
    throw new Error('Invalid or private system directory');
  }
  const packageFile = join(root, 'distribution/npm/package.json');
  if (!inside(root, realpathSync(packageFile)) || lstatSync(packageFile).isSymbolicLink()
      || isPrivateTaskStorePathWithin(root, packageFile)) throw new Error('Invalid core package path');
  const version = JSON.parse(readFileSync(packageFile, 'utf8')).version;
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version ?? '')) throw new Error('Invalid core version');
  const paths = filesUnder(root, system);
  const scripts = paths.filter(path => path.endsWith('.mjs'));
  const imports = parseImports(scripts);
  const knownSkills = new Set(paths.filter(path => path.endsWith(`${sep}SKILL.md`))
    .map(path => relative(system, path).split(sep)[0]));
  const skills = {};
  const unresolved = [];
  const manifestReview = {};
  for (const path of paths) {
    const from = portable(relative(root, path));
    const subpath = relative(system, path).split(sep);
    if (subpath.length < 2) continue;
    const name = subpath[0];
    const entry = skills[name] ??= {
      kind: knownSkills.has(name) ? 'skill' : 'module',
      scope: 'full', requiredSkills: [], requiredModules: [],
      imports: [], scriptHashes: {}, documentationHints: { skills: [], agents: [] },
      runtimeSignals: [],
    };
    const text = readFileSync(path, 'utf8');
    if (path.endsWith('.mjs')) {
      entry.scriptHashes[portable(relative(join(system, name), path))] = hash(Buffer.from(text));
      entry.runtimeSignals.push(...runtimeSignals(text, from));
      for (const specifier of imports[path]) {
        if (!specifier.startsWith('.')) continue;
        const target = resolve(dirname(path), specifier);
        if (!inside(root, target) || isPrivateTaskStorePathWithin(root, relative(root, target))) {
          unresolved.push({ from, specifier, reason: 'outside-or-private' });
          continue;
        }
        const item = { from, specifier, target: portable(relative(root, target)), exists: existsSync(target) };
        if (item.exists && !inside(root, realpathSync(target))) {
          unresolved.push({ from, specifier, reason: 'outside-or-private' });
          continue;
        }
        entry.imports.push(item);
        if (!item.exists) unresolved.push({ from, specifier, reason: 'missing' });
        if (inside(system, target)) {
          const targetSkill = relative(system, target).split(sep)[0];
          if (targetSkill && targetSkill !== name) {
            (knownSkills.has(targetSkill) ? entry.requiredSkills : entry.requiredModules).push(targetSkill);
          }
        }
      }
    } else {
      const hints = scanHints(text);
      entry.documentationHints.skills.push(...hints.skills.filter(skill => skill !== name));
      entry.documentationHints.agents.push(...hints.agents);
    }
  }
  for (const [name, entry] of Object.entries(skills)) {
    entry.requiredSkills = sorted(new Set(entry.requiredSkills));
    entry.requiredModules = sorted(new Set(entry.requiredModules));
    entry.documentationHints.skills = sorted(new Set(entry.documentationHints.skills));
    entry.documentationHints.agents = sorted(new Set(entry.documentationHints.agents));
    entry.runtimeSignals = entry.runtimeSignals
      .filter((signal, index, all) => all.findIndex(item =>
        item.path === signal.path && item.line === signal.line && item.reason === signal.reason) === index)
      .sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line || a.reason.localeCompare(b.reason));
    if (entry.kind !== 'skill') continue;
    const review = [
      { reason: 'optimization-level-not-declared', field: 'level' },
      { reason: 'minimum-core-version-not-declared', field: 'minCoreVersion' },
      ...entry.runtimeSignals,
      ...entry.documentationHints.skills.map(target => ({
        reason: 'documentation-skill-hint', target,
      })),
      ...entry.documentationHints.agents.map(target => ({
        reason: 'documentation-agent-hint', target,
      })),
      ...unresolved.filter(item => item.from.startsWith(`${SYSTEM}/${name}/`))
        .map(item => ({ reason: `unresolved-import:${item.reason}`, path: item.from, specifier: item.specifier })),
    ];
    entry.manifestCandidate = {
      schemaVersion: 'aikido.skill/1',
      status: 'review-required',
      scope: entry.scope,
      level: null,
      minCoreVersion: null,
      requiredSkills: entry.requiredSkills,
      requiredModules: entry.requiredModules,
      scriptHashes: entry.scriptHashes,
      reviewRequired: review,
    };
    manifestReview[name] = review;
  }
  return { schemaVersion: 'aikido-dependencies/1', coreVersion: version,
    analysis: 'static-esm-imports-only; runtime signals and documentation hints are not proven dependencies',
    analysisLimits: ['dynamic imports, script calls, and delegations are not exhaustively resolved'],
    manifestStatus: 'review-required',
    manifestReview,
    skills, unresolved };
}

async function worker() {
  const { SourceTextModule } = await import('node:vm');
  if (!SourceTextModule) throw new Error('Node VM module parser unavailable');
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  const paths = JSON.parse(input);
  const result = {};
  for (const path of paths) {
    const module = new SourceTextModule(readFileSync(path, 'utf8'), { identifier: path });
    result[path] = module.dependencySpecifiers;
  }
  process.stdout.write(JSON.stringify(result));
}

async function main(args) {
  if (args.length === 1 && args[0] === '--parse-imports') return worker();
  if (args.length !== 4 || args[0] !== '--root' || args[2] !== '--out') {
    throw new Error('Usage: dependency-graph.mjs --root <repository> --out <new-json-file>');
  }
  const report = dependencyGraph(resolve(args[1]));
  const output = resolve(args[3]);
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
  const reviewRequired = Object.values(report.manifestReview).reduce((sum, items) => sum + items.length, 0);
  process.stdout.write(`${JSON.stringify({ status: 'review-required',
    output, skills: Object.values(report.skills).filter(skill => skill.kind === 'skill').length,
    unresolved: report.unresolved.length,
    reviewRequired, manifestStatus: report.manifestStatus })}\n`);
  if (report.unresolved.length || reviewRequired) process.exitCode = 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(FILE)) {
  main(process.argv.slice(2)).catch(error => {
    process.stderr.write(`dependency-graph: ${error.message}\n`);
    process.exitCode = 1;
  });
}
