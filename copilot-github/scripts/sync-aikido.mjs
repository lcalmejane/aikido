#!/usr/bin/env node
// Shared AI-KIDO sync for skill catalog repositories (aikido-skills, aikido-skills-private): one command, short report.
//   node sync-aikido.mjs check  --root <repo> [--package <built package>]
//   node sync-aikido.mjs update --root <repo> --package <built package>
// check: legacy `prompts/` Memory Bank references (links, and quoted path segments in code) left in tracked text files, `catalog.json` `aikido.minVersion`
// (semver, not above the package version), then the repository's own `scripts/validate.mjs` when present.
// update: rewrites the references with the 1.6.0 migration's own rule (rewriteLinks), raises `aikido.minVersion`
// to the package version, then runs check. One JSON object on stdout; exit 1 when check finds anything.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// Same module in the package (lib/) and in the source tree (the maj skill): one rewrite rule, never a copy.
const linksModule = [join(here, '../lib/migrate-aikido-dir.mjs'),
  join(here, '../../.aikido/hard_points/system/maj/scripts/migrate-aikido-dir.mjs')].find(path => existsSync(path));
if (!linksModule) throw new Error('migrate-aikido-dir.mjs not found next to sync-aikido.mjs');
const { rewriteLinks } = await import(pathToFileURL(linksModule).href);

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const MAX_BYTES = 2 * 1024 * 1024;
const compare = (a, b) => { const x = SEMVER.exec(a).slice(1).map(Number), y = SEMVER.exec(b).slice(1).map(Number);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
const CODE = /\.(?:[cm]?[jt]s|tsx?|py|sh)$/i;
// In code, a path built from segments (`join('prompts', 'gen')`) escapes the link rule: rewrite the quoted segment
// only when another argument follows it, so a lone 'prompts' word (prompt texts) is never touched.
const SEGMENT = /(['"`])prompts\1(?=\s*,)/g;
// Regex sources escape the slash (`/prompts\\/gen/`); `.github\\/prompts\\/` (host folder) is kept.
const ESCAPED = /(?<![A-Za-z0-9_.\\/-])prompts\\\//g;
const rewrite = (path, text) => { const linked = rewriteLinks(text);
  return CODE.test(path) ? linked.replace(SEGMENT, "$1.aikido$1").replace(ESCAPED, "\\.aikido\\/") : linked; };
const occurrences = (text) => (text.match(/(?<![A-Za-z0-9_.-])@?\.aikido\/|\\\.aikido\\\/|(['"`])\.aikido\1(?=\s*,)/g) ?? []).length;

function trackedText(root) {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  const out = [];
  for (const path of files) {
    const full = join(root, path);
    if (!existsSync(full)) continue;
    const bytes = readFileSync(full);
    if (bytes.length > MAX_BYTES || bytes.includes(0)) continue;
    out.push({ path, text: bytes.toString('utf8') });
  }
  return out;
}

function packageVersion(pkg) {
  const version = JSON.parse(readFileSync(join(pkg, 'package-manifest.json'), 'utf8')).version;
  if (!SEMVER.test(version ?? '')) throw new Error('Package manifest has no x.y.z version');
  return version;
}

export function checkRepo(root, pkg) {
  const problems = [];
  const legacy = [];
  for (const { path, text } of trackedText(root)) {
    const count = occurrences(rewrite(path, text)) - occurrences(text);
    if (count > 0) legacy.push({ path, count });
  }
  if (legacy.length) problems.push(`${legacy.reduce((sum, item) => sum + item.count, 0)} legacy prompts/ reference(s) in ${legacy.length} file(s)`);
  const catalogPath = join(root, 'catalog.json');
  const minVersion = existsSync(catalogPath) ? JSON.parse(readFileSync(catalogPath, 'utf8')).aikido?.minVersion : undefined;
  if (!SEMVER.test(minVersion ?? '')) problems.push('catalog.json: aikido.minVersion must be x.y.z');
  else if (pkg && compare(minVersion, packageVersion(pkg)) > 0) problems.push(`catalog.json: aikido.minVersion ${minVersion} is above the package ${packageVersion(pkg)}`);
  let validate = 'absent';
  if (existsSync(join(root, 'scripts/validate.mjs'))) {
    const run = spawnSync(process.execPath, ['scripts/validate.mjs'], { cwd: root, encoding: 'utf8' });
    validate = run.status === 0 ? 'ok' : 'failed';
    if (run.status !== 0) problems.push(`scripts/validate.mjs failed: ${(run.stderr || run.stdout).trim().split('\n').slice(0, 3).join(' | ')}`);
  }
  return { schemaVersion: 1, status: problems.length ? 'failed' : 'ok', minVersion: minVersion ?? null, validate,
    problems, legacy: legacy.slice(0, 20), legacyFiles: legacy.length };
}

export function updateRepo(root, pkg) {
  const version = packageVersion(pkg);
  let rewritten = 0;
  for (const { path, text } of trackedText(root)) {
    const next = rewrite(path, text);
    if (next !== text) { writeFileSync(join(root, path), next); rewritten++; }
  }
  const catalogPath = join(root, 'catalog.json');
  if (existsSync(catalogPath)) {
    const raw = readFileSync(catalogPath, 'utf8');
    const catalog = JSON.parse(raw);
    const current = catalog.aikido?.minVersion;
    if (!SEMVER.test(current ?? '') || compare(current, version) < 0) {
      const { schemaVersion, ...rest } = catalog;
      const next = { schemaVersion, aikido: { ...catalog.aikido, minVersion: version }, ...rest };
      writeFileSync(catalogPath, `${JSON.stringify(next, null, 2)}\n`);
    }
  }
  return { rewritten, ...checkRepo(root, pkg) };
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const [command, ...args] = process.argv.slice(2);
    const value = (flag) => { const index = args.indexOf(flag); return index >= 0 ? args[index + 1] : undefined; };
    const root = value('--root'), pkg = value('--package');
    if (!root || !['check', 'update'].includes(command) || (command === 'update' && !pkg)) {
      throw new Error('Usage: sync-aikido.mjs check --root DIR [--package DIR] | update --root DIR --package DIR');
    }
    const result = command === 'update' ? updateRepo(resolve(root), resolve(pkg)) : checkRepo(resolve(root), pkg && resolve(pkg));
    process.stdout.write(`${JSON.stringify(result)}\n`);
    if (result.status !== 'ok') process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`AI-KIDO sync failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}
