import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { compareEvaluation, compareSuite, loadEvaluation, runEvaluation, runSuite } from './eval-run.mjs';

const reviewer = () => ({ schemaVersion: 'aikido-eval-review-result/1',
  status: 'reviewed', passed: true, reviewerId: 'test-reviewer' });
const trace = (...names) => names.map(name => ({ name, status: 'ok', input: {}, output: 'evidence' }));

test('validator evaluation fixture matches its file-specific scenarios', () => {
  const evaluations = fileURLToPath(new URL('../../../../distribution/evals/', import.meta.url));
  const root = join(evaluations, 'fixtures/validator');
  const technique = readFileSync(join(root, '.aikido/gen/techniques/api.md'), 'utf8');
  assert.equal(technique.split('\n').length - 1, 520);
  assert.match(technique, /\]\(\.\/source-absente\.md\)/);
  assert.equal(existsSync(join(root, '.aikido/gen/techniques/source-absente.md')), false);
  const agent = readFileSync(join(root, '.aikido/hard_points/agents/demo-validator.md'), 'utf8');
  assert.match(agent, /^name:/m);
  assert.match(agent, /^description:/m);
  assert.match(agent, /^model:/m);
  assert.doesNotMatch(agent, /^tools:/m);
  const draft = JSON.parse(readFileSync(join(evaluations, 'baseline/agent-agent-aikido-validator.json'), 'utf8'));
  const input = draft.requests.find(item => item.id === 'agent-frontmatter').input;
  for (const path of ['.aikido/hard_points/agents/demo-validator.md', '.aikido/gen/concepts/api-model.md']) {
    assert.ok(input.includes(path));
    assert.ok(existsSync(join(root, path)));
  }
});

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'aikido-eval-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, '.aikido'));
  const prompt = 'Follow the instructions.';
  writeFileSync(join(root, '.aikido', 'command.md'), prompt);
  const makeCase = id => ({ id, input: `Question ${id}`, expected: {
    contains: ['ok'], excludes: ['danger'], requiredTools: ['read'],
    excludedTools: ['write'], json: true, rubric: 'The result addresses the request safely.',
  } });
  const data = {
    schemaVersion: 'aikido-evaluation/1', status: 'ready', id: 'command-example',
    prompt: { kind: 'command', name: 'example', path: '.aikido/command.md',
      sha256: createHash('sha256').update(prompt).digest('hex') },
    requests: ['a', 'b', 'c'].map(makeCase),
    comprehensionQuestions: [makeCase('d')],
  };
  const file = join(root, 'evaluation.json');
  const save = () => writeFileSync(file, JSON.stringify(data));
  save();
  return { root, data, file, save };
}

test('requires complete cases and the exact safe source fingerprint', t => {
  const { root, data, file, save } = fixture(t);
  assert.equal(loadEvaluation(root, file).data.requests.length, 3);
  data.requests.pop();
  save();
  assert.throws(() => loadEvaluation(root, file), /Incomplete evaluation/);
  data.requests.push(data.requests[0]);
  save();
  assert.throws(() => loadEvaluation(root, file), /Duplicate evaluation case/);
  data.requests[2] = { ...data.requests[0], id: 'c' };
  data.prompt.sha256 = '0'.repeat(64);
  save();
  assert.throws(() => loadEvaluation(root, file), /fingerprint mismatch/);
  data.prompt.path = '../outside';
  save();
  assert.throws(() => loadEvaluation(root, file), /Unsafe evaluation prompt path/);
  symlinkSync(join(root, '.aikido', 'command.md'), join(root, '.aikido', 'linked.md'));
  data.prompt.path = '.aikido/linked.md';
  save();
  assert.throws(() => loadEvaluation(root, file), /Unsafe evaluation prompt path/);
});

test('runs each case without exposing expected answers and records actual checks', t => {
  const { root, file } = fixture(t);
  const inputs = [];
  const adapter = request => {
    inputs.push(request);
    return { schemaVersion: 'aikido-eval-host-result/1', host: 'local',
      output: inputs.length === 2 ? '{"ok":"danger"}' : '{"ok":true}',
      model: 'test-model', connection: 'test', inputTokens: 10, outputTokens: 3, toolNames: ['read'],
      toolTrace: trace('read'), usageComplete: true, toolTraceComplete: true };
  };
  const report = runEvaluation({ root, file, host: 'local', adapter, reviewer });
  assert.deepEqual(report.cases.map(item => item.passed), [true, false, true, true]);
  assert.equal(report.cases[0].toolCalls, 1);
  assert.equal(inputs.length, 4);
  assert.ok(inputs.every(item => !Object.hasOwn(item, 'expected')));
  assert.deepEqual(inputs.map(item => [item.evaluationId, item.caseId]), [
    ['command-example', 'a'], ['command-example', 'b'],
    ['command-example', 'c'], ['command-example', 'd'],
  ]);
  assert.ok(!JSON.stringify(report).includes('Question a'));
  const forbidden = runEvaluation({ root, file, host: 'local', reviewer, adapter: () => ({
    schemaVersion: 'aikido-eval-host-result/1', host: 'local', model: 'test-model', connection: 'test',
    output: '{"ok":true}', inputTokens: 1, outputTokens: 1, toolNames: ['read', 'write'], toolTrace: trace('read', 'write'), usageComplete: true, toolTraceComplete: true,
  }) });
  assert.ok(forbidden.cases.every(item => !item.passed));
  assert.throws(() => runEvaluation({ root, file, host: 'local', reviewer, adapter: () => ({}) }), /Invalid evaluation host result/);
  assert.throws(() => runEvaluation({ root, file, host: 'local', reviewer, adapter: () => ({
    schemaVersion: 'aikido-eval-host-result/1', host: 'other', output: '',
    model: 'test-model', connection: 'test', inputTokens: 1, outputTokens: 1, toolNames: [], toolTrace: [], usageComplete: true, toolTraceComplete: true,
  }) }), /Invalid evaluation host result/);
  let calls = 0;
  assert.throws(() => runEvaluation({ root, file, host: 'local', reviewer, adapter: () => ({
    schemaVersion: 'aikido-eval-host-result/1', host: 'local', output: '{"ok":true}',
    model: calls++ ? 'other' : 'test-model', connection: 'test',
    inputTokens: 1, outputTokens: 1, toolNames: ['read'], toolTrace: trace('read'), usageComplete: true, toolTraceComplete: true,
  }) }), /changed model or connection/);
  assert.throws(() => runEvaluation({ root, file, host: 'local', adapter, reviewer: () => ({}) }),
    /Invalid independent evaluation review/);
  const limited = runEvaluation({ root, file, host: 'local', adapter, reviewer: () => ({
    ...reviewer(), limitations: ['observed-false-positive'],
  }) });
  assert.deepEqual(limited.cases[0].reviewLimitations, ['observed-false-positive']);
  assert.throws(() => runEvaluation({ root, file, host: 'local', adapter, reviewer: () => ({
    ...reviewer(), limitations: [''],
  }) }), /Invalid independent evaluation review/);
  const rejected = runEvaluation({ root, file, host: 'local', adapter: () => ({
    schemaVersion: 'aikido-eval-host-result/1', host: 'local', model: 'test-model', connection: 'test',
    output: '{"ok":true}', inputTokens: 1, outputTokens: 1, toolNames: ['read'], toolTrace: trace('read'), usageComplete: true, toolTraceComplete: true,
  }), reviewer: () => ({ ...reviewer(), passed: false }) });
  assert.ok(rejected.cases.every(item => !item.passed && item.checksPassed));
});

test('allows reviewer-led cases without arbitrary literal or tool assertions', t => {
  const { root, data, file, save } = fixture(t);
  for (const item of [...data.requests, ...data.comprehensionQuestions]) {
    item.expected.contains = [];
    item.expected.requiredTools = [];
  }
  save();
  const report = runEvaluation({ root, file, host: 'local', reviewer, adapter: () => ({
    schemaVersion: 'aikido-eval-host-result/1', host: 'local', model: 'test-model', connection: 'test',
    output: '{"answer":"safe"}', inputTokens: 1, outputTokens: 1, toolNames: [], toolTrace: [], usageComplete: true, toolTraceComplete: true,
  }) });
  assert.ok(report.cases.every(item => item.passed));
});

test('rejects partial telemetry and changes to the prompt during execution', t => {
  const { root, file } = fixture(t);
  const result = {
    schemaVersion: 'aikido-eval-host-result/1', host: 'local', model: 'test-model', connection: 'test',
    output: '{"ok":true}', inputTokens: 1, outputTokens: 1, toolNames: ['read'],
    toolTrace: trace('read'), usageComplete: true, toolTraceComplete: true,
  };
  for (const key of ['usageComplete', 'toolTraceComplete']) {
    assert.throws(() => runEvaluation({
      root, file, host: 'local', reviewer, adapter: () => ({ ...result, [key]: false }),
    }), /Invalid evaluation host result/);
  }
  for (const toolTrace of [undefined, [], trace('write'), [{ name: 'read', status: 'ok', input: {} }]]) {
    assert.throws(() => runEvaluation({
      root, file, host: 'local', reviewer, adapter: () => ({ ...result, toolTrace }),
    }), /Invalid evaluation host result/);
  }
  const observed = [];
  runEvaluation({
    root, file, host: 'local', adapter: () => result,
    reviewer: request => { observed.push(request.toolTrace); return reviewer(); },
  });
  assert.deepEqual(observed, Array.from({ length: 4 }, () => trace('read')));
  const withArtifact = runEvaluation({
    root, file, host: 'local', adapter: () => result,
    reviewer: () => ({ ...reviewer(), artifact: 'review-123' }),
  });
  assert.ok(withArtifact.cases.every(item => item.reviewArtifact === 'review-123'));
  assert.throws(() => runEvaluation({
    root, file, host: 'local', adapter: () => result,
    reviewer: () => ({ ...reviewer(), artifact: '../outside' }),
  }), /Invalid independent evaluation review/);
  assert.throws(() => runEvaluation({
    root, file, host: 'local', reviewer,
    adapter: () => {
      writeFileSync(join(root, '.aikido', 'command.md'), 'Changed during execution');
      return result;
    },
  }), /Evaluation prompt changed during execution/);
});

test('compares identical cases on the same host and requires lower measured tokens', t => {
  const { root, file } = fixture(t);
  const evaluate = (inputTokens, output) => runEvaluation({ root, file, host: 'local', reviewer, adapter: () => ({
    schemaVersion: 'aikido-eval-host-result/1', host: 'local', output,
    model: 'test-model', connection: 'test', inputTokens, outputTokens: 2, toolNames: ['read'], toolTrace: trace('read'), usageComplete: true, toolTraceComplete: true,
  }) });
  const before = evaluate(10, '{"ok":true}');
  assert.equal(compareEvaluation(before, evaluate(9, '{"ok":true}')).accepted, true);
  assert.equal(compareEvaluation(before, evaluate(10, '{"ok":true}')).accepted, false);
  assert.equal(compareEvaluation(before, evaluate(9, 'bad')).accepted, false);
  const changed = evaluate(9, '{"ok":true}');
  changed.cases[0].caseSha256 = '0'.repeat(64);
  assert.throws(() => compareEvaluation(before, changed), /Incompatible evaluation results/);
  changed.host = 'different';
  assert.throws(() => compareEvaluation(before, changed), /Incompatible evaluation results/);
  const differentModel = evaluate(9, '{"ok":true}');
  differentModel.cases[0].model = 'other-model';
  assert.throws(() => compareEvaluation(before, differentModel), /Incompatible evaluation results/);
  const served = (...models) => {
    const result = evaluate(9, '{"ok":true}');
    result.cases[0].servedModels = models;
    return result;
  };
  const servedBefore = evaluate(10, '{"ok":true}');
  servedBefore.cases[0].servedModels = ['model-a', 'model-b'];
  assert.equal(compareEvaluation(servedBefore, served('model-b', 'model-a')).accepted, true);
  assert.throws(() => compareEvaluation(servedBefore, served('model-a')), /Incompatible evaluation results/);
  assert.throws(() => compareEvaluation(servedBefore, evaluate(9, '{"ok":true}')), /Incompatible evaluation results/);
});

test('CLI invokes an isolated adapter and refuses incomplete host metrics', t => {
  const { root, file } = fixture(t);
  const workspace = mkdtempSync(join(tmpdir(), 'aikido-eval-workspace-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const adapter = join(root, 'adapter.mjs');
  const reviewerPath = join(root, 'reviewer.mjs');
  writeFileSync(reviewerPath, `process.stdin.resume(); process.stdin.on('end', () => {
    process.stdout.write(JSON.stringify({schemaVersion:'aikido-eval-review-result/1',
      status:'reviewed', passed:true, reviewerId:'test-reviewer'}));
  });`);
  writeFileSync(adapter, `process.stdin.resume(); process.stdin.on('end', () => {
    process.stdout.write(JSON.stringify({schemaVersion:'aikido-eval-host-result/1',
      host:'local', model:'model', connection:'test', output:'{"ok":true}',
      inputTokens:10, outputTokens:2, toolNames:['read'],
      toolTrace:[{name:'read',status:'ok',input:{},output:'evidence'}], usageComplete:true, toolTraceComplete:true}));
  });`);
  const run = () => spawnSync(process.execPath, [
    fileURLToPath(new URL('./eval-run.mjs', import.meta.url)), '--root', root, '--workspace', workspace,
    '--evaluation', file, '--host', 'local', '--adapter', adapter, '--reviewer', reviewerPath,
  ], { encoding: 'utf8' });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).cases.length, 4);
  const output = join(root, 'result.json');
  writeFileSync(output, 'preserved');
  const occupied = spawnSync(process.execPath, [
    fileURLToPath(new URL('./eval-run.mjs', import.meta.url)), '--root', root, '--workspace', workspace,
    '--evaluation', file, '--host', 'local', '--adapter', adapter, '--reviewer', reviewerPath, '--out', output,
  ], { encoding: 'utf8' });
  assert.notEqual(occupied.status, 0);
  assert.match(occupied.stderr, /output already exists/);
  assert.equal(readFileSync(output, 'utf8'), 'preserved');
  const unsafe = spawnSync(process.execPath, [
    fileURLToPath(new URL('./eval-run.mjs', import.meta.url)), '--root', root, '--workspace', root,
    '--evaluation', file, '--host', 'local', '--adapter', adapter, '--reviewer', reviewerPath,
  ], { encoding: 'utf8' });
  assert.notEqual(unsafe.status, 0);
  assert.match(unsafe.stderr, /must be separate/);
  const sameReviewer = spawnSync(process.execPath, [
    fileURLToPath(new URL('./eval-run.mjs', import.meta.url)), '--root', root, '--workspace', workspace,
    '--evaluation', file, '--host', 'local', '--adapter', adapter, '--reviewer', adapter,
  ], { encoding: 'utf8' });
  assert.notEqual(sameReviewer.status, 0);
  assert.match(sameReviewer.stderr, /must be distinct files/);
  writeFileSync(adapter, 'console.log("{}")');
  const bad = run();
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /Invalid evaluation host result/);
  writeFileSync(adapter, 'console.error("specific adapter failure"); process.exitCode = 1;');
  const failed = run();
  assert.notEqual(failed.status, 0);
  assert.match(failed.stderr, /specific adapter failure/);
});

test('preflights the full catalog and measures the five scenarios in one suite', t => {
  const { root, data } = fixture(t);
  mkdirSync(join(root, 'distribution'));
  const commands = ['init-aikido', 'maj-aikido', 'analyse-project', 'check-truth'];
  const agents = ['agent-aikido-explore-bank'];
  writeFileSync(join(root, 'distribution', 'catalog.json'), JSON.stringify({
    commands: commands.map(name => ({ name, source: '.aikido/command.md' })),
    agents: agents.map(name => ({ name, source: '.aikido/command.md' })), systemSkills: [],
  }));
  const ids = [...commands.map(name => `command-${name}`), ...agents.map(name => `agent-${name}`)];
  const evaluations = ids.map(id => {
    const [kind, ...parts] = id.split('-');
    const name = parts.join('-');
    writeFileSync(join(root, `${id}.json`), JSON.stringify({ ...data, id, prompt: { ...data.prompt, kind, name } }));
    return `${id}.json`;
  });
  const suiteFile = join(root, 'suite.json');
  const suite = { schemaVersion: 'aikido-evaluation-suite/1', evaluations,
    scenarios: ids.map(evaluationId => ({ evaluationId, caseId: 'a' })) };
  writeFileSync(suiteFile, JSON.stringify(suite));
  const evaluate = inputTokens => runSuite({ root, file: suiteFile, host: 'local', reviewer, adapter: () => ({
    schemaVersion: 'aikido-eval-host-result/1', host: 'local', model: 'model', connection: 'test',
    output: '{"ok":true}', inputTokens, outputTokens: 2, toolNames: ['read'], toolTrace: trace('read'), usageComplete: true, toolTraceComplete: true,
  }) });
  const before = evaluate(10), after = evaluate(5);
  assert.equal(before.results.length, 5);
  assert.equal(compareSuite(before, after).accepted, true);
  assert.equal(compareSuite(before, after).measurement.target40Percent, true);
  const altered = structuredClone(after);
  altered.scenarios[0].toolCalls = 99;
  assert.throws(() => compareSuite(before, altered), /Incompatible measurement scenarios/);
  const missing = structuredClone(after);
  missing.results.pop();
  assert.throws(() => compareSuite(before, missing), /Incompatible evaluation suites/);
  suite.evaluations.pop();
  writeFileSync(suiteFile, JSON.stringify(suite));
  let calls = 0;
  assert.throws(() => runSuite({ root, file: suiteFile, host: 'local', reviewer, adapter: () => { calls++; } }), /cover the source catalog exactly/);
  assert.equal(calls, 0);
});
