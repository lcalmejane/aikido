import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { applyPlan, skillLevel, familyIds, planFamily, prepareAfter, promptPaths } from './optimize.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const families = ['tasks-workflows', 'plans-index', 'search-agents', 'writing-agents', 'project-commands', 'creation-misc'];
const result = (id, passed, tokens, path = `.aikido/hard_points/commands/${id}.md`) => ({
  schemaVersion: 'aikido-evaluation-result/1', host: 'core-agent', evaluationId: id, prompt: { path },
  cases: passed.map((ok, index) => ({ id: `c${index}`, kind: 'request', caseSha256: 'a'.repeat(64), passed: ok,
    checksPassed: true, reviewPassed: ok, reviewerId: 'reviewer', model: 'omniroute/auto', connection: 'omniroute-direct',
    inputTokens: tokens, outputTokens: 0, toolCalls: 0 })),
});

test('families cover every baseline evaluation exactly once', () => {
  const baseline = join(here, '../../../../distribution/evals/baseline');
  const all = families.flatMap(name => familyIds(name));
  assert.equal(new Set(all).size, all.length);
  assert.deepEqual(all.sort(), readdirSync(baseline).map(file => file.replace(/\.json$/, '')).sort());
  assert.throws(() => familyIds('unknown'), /Unknown family/);
});

test('prompt paths include on-demand references and refuse escapes', () => {
  assert.deepEqual(promptPaths({ path: '.aikido/hard_points/system/maj/SKILL.md' }),
    ['.aikido/hard_points/system/maj/SKILL.md', '.aikido/hard_points/system/maj/references']);
  assert.deepEqual(promptPaths({ path: '.aikido/hard_points/commands/learn.md' }),
    ['.aikido/hard_points/commands/learn.md', '.aikido/hard_points/commands/learn.references']);
  assert.throws(() => promptPaths({ path: '../x.md' }), /Invalid/);
});

const data = { families: { demo: ['a', 'b', 'c', 'd'] } };
const before = { schemaVersion: 'aikido-evaluation-suite-result/1',
  results: [result('a', [true, false], 100), result('b', [true, true], 100), result('c', [true], 100)] };
const after = { a: result('a', [true, true], 80), b: result('b', [true, false], 50) };

test('plan keeps only prompts that pass at least as often with fewer tokens', () => {
  const plan = planFamily('demo', before, after, data);
  assert.deepEqual(plan.keep, ['a']);
  assert.deepEqual(plan.decisions.map(item => item.reason),
    ['pass-kept-and-tokens-down', 'fewer-passes', 'no-after-result', 'no-before-result']);
  assert.deepEqual(plan.revert, [...promptPaths({ path: '.aikido/hard_points/commands/b.md' }), ...promptPaths({ path: '.aikido/hard_points/commands/c.md' })]);
  assert.match(plan.planId, /^[a-f0-9]{16}$/);
  assert.equal(planFamily('demo', before, after, data).planId, plan.planId);
  assert.throws(() => planFamily('demo', { results: [] }, after, data), /suite result/);
});

test('apply restores rejected paths from the ref and refuses a stale plan or ref', () => {
  const plan = planFamily('demo', before, after, data);
  const calls = [];
  const run = (cmd, args) => { calls.push(args.slice(2).join(' ')); return args.includes('ls-tree') && args.at(-1).endsWith('.md') ? 'x' : ''; };
  const applied = applyPlan(plan, plan.planId, 'f00c360', '/nonexistent-root', run);
  assert.deepEqual(applied.restored, ['.aikido/hard_points/commands/b.md', '.aikido/hard_points/commands/c.md']);
  assert.ok(calls.includes('restore --source=f00c360 -- .aikido/hard_points/commands/b.md'));
  assert.throws(() => applyPlan(plan, '0'.repeat(16), 'f00c360', '/x', run), /stale/);
  assert.throws(() => applyPlan(plan, plan.planId, '--force', '/x', run), /ref/);
});

test('prepare-after re-pins the prompt fingerprint and keeps cases identical', t => {
  const dir = mkdtempSync(join(tmpdir(), 'aikido-opt-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const sub of ['suites', 'root/.aikido', 'out']) mkdirSync(join(dir, sub), { recursive: true });
  const suite = { id: 'a', prompt: { path: '.aikido/a.md', sha256: '0'.repeat(64) }, requests: [{ id: 'r' }] };
  writeFileSync(join(dir, 'suites/a.json'), JSON.stringify(suite));
  writeFileSync(join(dir, 'root/.aikido/a.md'), 'new prompt');
  assert.deepEqual(prepareAfter('one', join(dir, 'suites'), join(dir, 'root'), join(dir, 'out'), { families: { one: ['a'] } }),
    [{ evaluationId: 'a', changed: true }]);
  const out = JSON.parse(readFileSync(join(dir, 'out/a.json'), 'utf8'));
  assert.deepEqual(out.requests, suite.requests);
  assert.match(out.prompt.sha256, /^[a-f0-9]{64}$/);
  assert.notEqual(out.prompt.sha256, suite.prompt.sha256);
});

test('--skill delegates to skill-manage level with --name (OP7)', () => {
  let seen;
  skillLevel(['--skill', 'ext', '--level', 'N2'], (argv) => { seen = argv; return { status: 'level_set' }; });
  assert.deepEqual(seen, ['level', '--name', 'ext', '--level', 'N2']);
});
