import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { test } from 'node:test';
import { fixtureFor, hostResult, installedFor, loadEvaluation, validateRequest } from '../evals/adapters/core-agent-local.mjs';

const hash = text => createHash('sha256').update(text).digest('hex');
const model = 'auto';

function fixture() {
  const prompt = 'Agent instructions';
  const input = 'Search within the concepts directory';
  const request = { schemaVersion: 'aikido-eval-host-request/1', host: 'local', kind: 'request',
    sourceRoot: realpathSync('.'), evaluationId: 'agent-agent-aikido-explore-bank',
    caseId: 'no-result', promptPath: 'prompts/agent.md', prompt, input };
  const evaluation = { id: request.evaluationId, status: 'ready', prompt: { path: request.promptPath, sha256: hash(prompt) },
    requests: [{ id: request.caseId, input }], comprehensionQuestions: [] };
  const toolTrace = [{ name: 'workspace_search', status: 'ok', input: { query: 'x' }, output: '{"matches":[]}' }];
  const report = { status: 'unreviewed', httpStatus: 200, fixtureUnchanged: true, sourceRoot: request.sourceRoot,
    evaluationId: request.evaluationId, caseId: request.caseId, fixture: 'explore-bank',
    installedPrompt: request.promptPath, promptSha256: hash(prompt), inputSha256: hash(input),
    result: { mode: 'plan', readOnly: true, output: 'No matches',
      usage: { inputTokens: 10, outputTokens: 2, requests: 1 },
      progress: [{ text: `model.request:${model}` }],
      routes: [{ agent: request.promptPath, providerId: 'omniroute-auto', backup: false }],
      report: { models: [{ connection: 'OmniRoute direct', requestedModel: model, reportedModel: null }] },
      tools: [{ name: 'workspace_search', status: 'ok' }] } };
  return { request, evaluation, report, evidence: { toolTrace, modelRequests: [model], servedModels: [{ model: 'qwen/qwen3', provider: 'xkiro' }], contentStreams: [1] } };
}

test('local adapter binds cases, actual route and tool evidence to the host result', () => {
  const { request, evaluation, report, evidence } = fixture();
  validateRequest(request, evaluation);
  const result = hostResult(request, report, evidence);
  assert.deepEqual(result.toolTrace, evidence.toolTrace);
  assert.deepEqual(result.toolNames, ['workspace_search']);
  assert.equal(result.usageComplete, true);
  assert.equal(result.model, 'omniroute/auto');
  assert.deepEqual(result.servedModels, ['xkiro/qwen/qwen3']);
  assert.throws(() => validateRequest({ ...request, input: 'changed' }, evaluation), /mismatched/);
  assert.throws(() => validateRequest({ ...request, kind: 'comprehension' }, evaluation), /mismatched/);
});

test('local adapter binds each supported agent and special fixture to its own evaluation', () => {
  for (const [name, caseId, fixtureName, isCommand] of [
    ['explore-code', 'missing-plan', 'explore-code-no-plan'],
    ['truth-evaluator', 'fast-path-stale', 'truth-evaluator'],
    ['validator', 'validate-one-file', 'validator'],
    ['check-truth', 'verify-document', 'check-truth', true],
    ['analyse-project', 'analyse', 'analyse-project', true],
  ]) {
    const { request, evaluation, report, evidence } = fixture();
    request.evaluationId = evaluation.id = report.evaluationId = isCommand ? `command-${name}` : `agent-agent-aikido-${name}`;
    request.caseId = report.caseId = caseId;
    evaluation.requests[0].id = caseId;
    report.fixture = fixtureName;
    validateRequest(request, evaluation);
    assert.equal(hostResult(request, report, evidence).usageComplete, true);
    report.fixture = 'explore-bank';
    assert.throws(() => hostResult(request, report, evidence), /Incomplete or inconsistent/);
  }
  const { request, evaluation } = fixture();
  assert.throws(() => validateRequest({ ...request, evaluationId: 'agent-agent-aikido-unknown' }, evaluation), /Unsupported/);
  assert.throws(() => validateRequest(request, { ...evaluation, id: 'another-evaluation' }), /mismatched/);
  assert.throws(() => validateRequest(request, { ...evaluation, status: 'draft' }), /mismatched/);
});

test('local adapter reads the fixture declared by each ready suite', () => {
  assert.equal(fixtureFor(loadEvaluation('agent-agent-aikido-explore-code'), 'missing-plan'), 'explore-code-no-plan');
  assert.equal(fixtureFor(loadEvaluation('agent-agent-aikido-explore-code'), 'ignored-file'), 'explore-code');
  assert.throws(() => loadEvaluation('../baseline/x'), /Unsupported/);
  assert.throws(() => fixtureFor({ fixture: { default: '../x' } }, 'a'), /no fixture/);
});

test('local adapter rejects incomplete or unrelated evidence', () => {
  for (const change of [
    report => { report.result.usage.partial = true; },
    report => { report.result.usage.requests = 2; },
    report => { report.result.routes[0].backup = true; },
    report => { report.result.report.models[0].requestedModel = 'other'; },
    report => { report.fixtureUnchanged = false; },
    report => { report.inputSha256 = hash('another input'); },
    report => { report.result.tools[0].status = 'error'; },
  ]) {
    const { request, report, evidence } = fixture();
    change(report);
    assert.throws(() => hostResult(request, report, evidence), /Incomplete or inconsistent/);
  }
  const { request, report, evidence } = fixture();
  evidence.modelRequests[0] = 'other';
  assert.throws(() => hostResult(request, report, evidence), /Incomplete or inconsistent/);
});

test('local adapter requires the model actually served for every OmniRoute auto request', () => {
  for (const change of [
    evidence => { delete evidence.servedModels; },
    evidence => { evidence.servedModels = []; },
    evidence => { evidence.servedModels[0].model = 'auto/best-coding'; },
    evidence => { evidence.servedModels[0].model = null; },
    evidence => { evidence.servedModels[0].provider = ''; },
  ]) {
    const { request, report, evidence } = fixture();
    change(evidence);
    assert.throws(() => hostResult(request, report, evidence), /Incomplete or inconsistent/);
  }
});

test('local adapter rejects interleaved or unverified model streams', () => {
  for (const streams of [[2], [], undefined]) {
    const { request, report, evidence } = fixture();
    evidence.contentStreams = streams;
    assert.throws(() => hostResult(request, report, evidence), /Interleaved/);
  }
});

test('suites may declare where the probe installs their prompt', () => {
  assert.equal(installedFor(loadEvaluation('command-init-aikido'), 'new-project', 'x'), '.github/prompts/init-aikido.prompt.md');
  assert.equal(installedFor(loadEvaluation('command-init-aikido'), 'already-initialized', 'x'), 'x');
  assert.equal(installedFor(loadEvaluation('command-maj-aikido'), 'conflict', 'x'), '.github/prompts/maj-aikido.prompt.md');
  assert.equal(installedFor({ fixture: { installed: { '*': '../escape' } } }, 'a', 'x'), 'x');
});
