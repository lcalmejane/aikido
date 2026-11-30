#!/usr/bin/env node
// optimize/1 — measure → compare → plan (with ID) → keep or revert, one prompt family at a time.
//   --family ID --list                                  evaluation ids of the family
//   --family ID --before SUITE.json --after-dir DIR     decision plan (JSON) for the family
//   ... --apply PLAN_ID --revert-ref REF                restores rejected prompts from REF (git)
//   --family ID --prepare-after DIR --root ROOT --suites DIR  copies the family suites re-pinned to ROOT's prompts
// "After" results are eval-run --evaluation outputs named <evaluationId>.json in DIR.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareEvaluation } from './eval-run.mjs';
import { run as runSkillManage } from './_shared/skill-manage/skill-manage.mjs';

const FILE = fileURLToPath(import.meta.url);
const registry = JSON.parse(readFileSync(join(dirname(FILE), 'families.json'), 'utf8'));
const safeRef = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/;

export function familyIds(family, data = registry) {
  const ids = data.families?.[family];
  if (!Array.isArray(ids) || !ids.length) throw new Error(`Unknown family: ${family}`);
  return ids;
}

// The prompt and its on-demand references move together: a rejected file is restored with them.
export function promptPaths(prompt) {
  const path = prompt?.path;
  if (typeof path !== 'string' || isAbsolute(path) || path.split('/').includes('..')) throw new Error('Invalid prompt path');
  return [path, path.endsWith('/SKILL.md') ? `${dirname(path)}/references` : path.replace(/\.md$/, '.references')];
}

export function planFamily(family, before, afterResults, data = registry) {
  if (before?.schemaVersion !== 'aikido-evaluation-suite-result/1' || !Array.isArray(before.results)) {
    throw new Error('Before must be an eval-run suite result');
  }
  const decisions = familyIds(family, data).map(id => {
    const previous = before.results.find(item => item.evaluationId === id);
    const after = afterResults[id];
    if (!previous) return { evaluationId: id, accepted: false, reason: 'no-before-result' };
    if (!after) return { evaluationId: id, accepted: false, reason: 'no-after-result', paths: promptPaths(previous.prompt) };
    const comparison = compareEvaluation(previous, after);
    const reason = comparison.accepted ? 'pass-kept-and-tokens-down'
      : comparison.afterPassed < comparison.beforePassed ? 'fewer-passes' : 'tokens-not-down';
    return { evaluationId: id, ...comparison, reason, paths: promptPaths(after.prompt) };
  });
  const body = { schemaVersion: 'aikido-optimize-plan/1', family, decisions };
  const planId = createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 16);
  return { ...body, planId,
    keep: decisions.filter(item => item.accepted).map(item => item.evaluationId),
    revert: decisions.filter(item => !item.accepted && item.paths).flatMap(item => item.paths) };
}

// Cases stay byte-identical (same caseSha256); only the prompt fingerprint follows the rewritten file.
export function prepareAfter(family, suitesDir, root, outDir, data = registry) {
  return familyIds(family, data).map(id => {
    const suite = JSON.parse(readFileSync(join(suitesDir, `${id}.json`), 'utf8'));
    const [path] = promptPaths(suite.prompt);
    const sha256 = createHash('sha256').update(readFileSync(join(root, path))).digest('hex');
    writeFileSync(join(outDir, `${id}.json`), `${JSON.stringify({ ...suite, prompt: { ...suite.prompt, sha256 } }, null, 2)}\n`, { flag: 'wx' });
    return { evaluationId: id, changed: sha256 !== suite.prompt.sha256 };
  });
}

export function applyPlan(plan, planId, ref, root, run = execFileSync) {
  if (plan.planId !== planId) throw new Error('Plan ID does not match the current measurement (stale plan)');
  if (!safeRef.test(ref ?? '')) throw new Error('Invalid revert ref');
  const restored = [];
  for (const path of plan.revert) {
    const known = run('git', ['-C', root, 'ls-tree', '-r', '--name-only', ref, '--', path], { encoding: 'utf8' }).trim();
    if (known) { run('git', ['-C', root, 'restore', `--source=${ref}`, '--', path]); restored.push(path); }
    else if (existsSync(join(root, path))) { run('git', ['-C', root, 'rm', '-r', '-q', '--', path]); restored.push(`${path} (removed)`); }
  }
  return { planId, ref, restored };
}

// OP7: `--skill NAME --level N1|N2|N3 [--requires a,b] [--min-core x.y.z] [--revert original] [--dry-run]`
// changes the level of an installed external skill through skill-manage (one mechanism).
export function skillLevel(argv, run = runSkillManage) {
  return run(['level', ...argv.map(item => (item === '--skill' ? '--name' : item))]);
}

function cli(argv) {
  const arg = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  if (arg('--skill')) return skillLevel(argv);
  const family = arg('--family');
  if (!family) throw new Error('Usage: optimize.mjs --family ID (--list | --before FILE --after-dir DIR [--apply PLAN_ID --revert-ref REF])');
  if (argv.includes('--list')) return familyIds(family);
  if (arg('--prepare-after')) {
    return prepareAfter(family, realpathSync(resolve(arg('--suites'))), realpathSync(resolve(arg('--root'))),
      realpathSync(resolve(arg('--prepare-after'))));
  }
  const before = JSON.parse(readFileSync(resolve(arg('--before')), 'utf8'));
  const dir = realpathSync(resolve(arg('--after-dir')));
  const after = Object.fromEntries(familyIds(family).filter(id => existsSync(join(dir, `${id}.json`)))
    .map(id => [id, JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8'))]));
  const plan = planFamily(family, before, after);
  if (!arg('--apply')) return plan;
  const root = realpathSync(resolve(dirname(FILE), '../../../..'));
  return { plan, applied: applyPlan(plan, arg('--apply'), arg('--revert-ref'), root) };
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === FILE) {
  try { process.stdout.write(`${JSON.stringify(cli(process.argv.slice(2)))}\n`); }
  catch (error) { process.stderr.write(`optimize: ${error.message}\n`); process.exitCode = 1; }
}
