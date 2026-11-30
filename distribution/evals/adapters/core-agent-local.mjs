#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// AIKIDO_EVAL_SUITES_DIR selects re-pinned "after" suites (optimize.mjs --prepare-after).
const evaluations = process.env.AIKIDO_EVAL_SUITES_DIR
  ? realpathSync(process.env.AIKIDO_EVAL_SUITES_DIR) : resolve(dirname(fileURLToPath(import.meta.url)), '../baseline');
// Default route: OmniRoute auto. A fixed local model (e.g. edge0_35b) is selected with
// AIKIDO_EVAL_MODEL, AIKIDO_EVAL_PROVIDER_ID and AIKIDO_EVAL_CONNECTION (the probe uses the same values).
const model = process.env.AIKIDO_EVAL_MODEL ?? 'auto';
const providerId = process.env.AIKIDO_EVAL_PROVIDER_ID ?? 'omniroute-auto';
const connection = process.env.AIKIDO_EVAL_CONNECTION ?? 'OmniRoute direct';
const resultModel = process.env.AIKIDO_EVAL_MODEL_LABEL ?? 'omniroute/auto';
const resultConnection = process.env.AIKIDO_EVAL_CONNECTION_LABEL ?? 'omniroute-direct';
const servedIdentity = value => typeof value === 'string' && value.trim() && value.length <= 120
  && !/[\u0000-\u001f\u007f]/u.test(value) && value !== 'keepalive' && !/^auto(?:\/|$)/i.test(value);
// A suite is runnable once it is ready and declares its fixture: { default, cases: { caseId: dir } }.
export function loadEvaluation(evaluationId) {
  if (typeof evaluationId !== 'string' || !/^(agent|command|skill)-[a-z0-9-]+$/.test(evaluationId)) {
    throw new Error('Unsupported local evaluation');
  }
  let evaluation;
  try { evaluation = JSON.parse(readFileSync(join(evaluations, `${evaluationId}.json`), 'utf8')); }
  catch { throw new Error('Unsupported local evaluation'); }
  if (evaluation.id !== evaluationId || evaluation.status !== 'ready') throw new Error('Unsupported local evaluation');
  return evaluation;
}

// Where the probe installs the prompt when the fixture cannot hold it at its source path.
export function installedFor(evaluation, caseId, fallback) {
  const installed = evaluation.fixture?.installed;
  const path = installed?.[caseId] ?? installed?.['*'];
  return typeof path === 'string' && /^[A-Za-z0-9._/-]+$/.test(path) && !path.split('/').includes('..') ? path : fallback;
}

export function fixtureFor(evaluation, caseId) {
  const fixture = evaluation.fixture?.cases?.[caseId] ?? evaluation.fixture?.default;
  if (typeof fixture !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(fixture)) throw new Error('Evaluation has no fixture');
  return fixture;
}

const caseIds = evaluation => new Set([...evaluation.requests, ...evaluation.comprehensionQuestions].map(item => item.id));

export function validateRequest(request, evaluation) {
  const prompt = evaluation.prompt;
  const entries = request.kind === 'request' ? evaluation.requests
    : request.kind === 'comprehension' ? evaluation.comprehensionQuestions : [];
  const candidate = entries.find(item => item.id === request.caseId);
  if (request.schemaVersion !== 'aikido-eval-host-request/1' || !/^[a-z0-9][a-z0-9-]*$/.test(request.host ?? '')
      || evaluation.id !== request.evaluationId
      || evaluation.status !== 'ready' || !caseIds(evaluation).has(request.caseId) || !candidate || candidate.input !== request.input
      || request.promptPath !== prompt.path || typeof request.prompt !== 'string'
      || createHash('sha256').update(request.prompt).digest('hex') !== prompt.sha256) {
    throw new Error('Unsupported or mismatched local evaluation request');
  }
}

export function hostResult(request, report, evidence) {
  const expectedFixture = fixtureFor(loadEvaluation(request.evaluationId), request.caseId);
  const result = report.result;
  const usage = result?.usage;
  const routes = result?.routes;
  const models = result?.report?.models;
  const toolTrace = evidence?.toolTrace;
  const modelRequests = evidence?.modelRequests;
  const served = evidence?.servedModels;
  const count = value => Number.isSafeInteger(value) && value >= 0;
  // Named checks so a rejection says which evidence is missing or inconsistent.
  const failed = [
    ["report.status !== 'unreviewed'", () => report.status !== 'unreviewed'],
    ["report.httpStatus !== 200", () => report.httpStatus !== 200],
    ["report.fixtureUnchanged !== true", () => report.fixtureUnchanged !== true],
    ["report.sourceRoot !== realpathSync(request.sourceR", () => report.sourceRoot !== realpathSync(request.sourceRoot)],
    ["report.evaluationId !== request.evaluationId", () => report.evaluationId !== request.evaluationId],
    ["report.caseId !== request.caseId", () => report.caseId !== request.caseId],
    ["report.fixture !== expectedFixture", () => report.fixture !== expectedFixture],
    ["report.installedPrompt !== request.promptPath", () => report.installedPrompt !== installedFor(loadEvaluation(request.evaluationId), request.caseId, request.promptPath)],
    ["report.promptSha256 !== createHash('sha256').updat", () => report.promptSha256 !== createHash('sha256').update(request.prompt).digest('hex')],
    ["report.inputSha256 !== createHash('sha256').update", () => report.inputSha256 !== createHash('sha256').update(request.input).digest('hex')],
    ["result?.mode !== 'plan'", () => result?.mode !== 'plan'],
    ["result.readOnly !== true", () => result.readOnly !== true],
    ["typeof result.output !== 'string'", () => typeof result.output !== 'string'],
    ["!usage", () => !usage],
    ["usage.partial === true", () => usage.partial === true],
    ["!count(usage.inputTokens)", () => !count(usage.inputTokens)],
    ["!count(usage.outputTokens)", () => !count(usage.outputTokens)],
    ["!count(usage.requests)", () => !count(usage.requests)],
    ["!usage.requests", () => !usage.requests],
    ["!Array.isArray(result.progress)", () => !Array.isArray(result.progress)],
    ["!Array.isArray(modelRequests)", () => !Array.isArray(modelRequests)],
    ["modelRequests.length !== usage.requests", () => modelRequests.length !== usage.requests],
    ["modelRequests.some(requested => requested !== mode", () => modelRequests.some(requested => requested !== model)],
    ["!Array.isArray(served)", () => !Array.isArray(served)],
    ["served.length !== modelRequests.length", () => served.length !== modelRequests.length],
    ["served.some(item => !servedIdentity(item?.model) |", () => served.some(item => !servedIdentity(item?.model) || (item.provider !== null && !servedIdentity(item.provider)))],
    ["!Array.isArray(routes)", () => !Array.isArray(routes)],
    ["!routes.length", () => !routes.length],
    ["routes.some(route => route.providerId !== provider", () => routes.some(route => route.providerId !== providerId
        || route.backup !== false || (route.agent !== '' && route.agent !== request.promptPath))],
    ["!Array.isArray(models)", () => !Array.isArray(models)],
    ["!models.length", () => !models.length],
    ["models.some(entry => entry.connection !== connecti", () => models.some(entry => entry.connection !== connection || entry.requestedModel !== model)],
    ["!Array.isArray(toolTrace)", () => !Array.isArray(toolTrace)],
    ["!Array.isArray(result.tools)", () => !Array.isArray(result.tools)],
    ["toolTrace.length !== result.tools.length", () => toolTrace.length !== result.tools.length],
    ["toolTrace.some((call, index) => call.name !== resu", () => toolTrace.some((call, index) => call.name !== result.tools[index].name || call.status !== result.tools[index].status)],
  ].filter(([, broken]) => { try { return broken(); } catch { return true; } }).map(([name]) => name);
  if (failed.length) {
    throw new Error(`Incomplete or inconsistent Core Agent evidence: ${failed.join(' | ')}`);
  }
  if (!Array.isArray(evidence.contentStreams) || evidence.contentStreams.length !== modelRequests.length
      || evidence.contentStreams.some(count => !Number.isSafeInteger(count) || count > 1)) {
    throw new Error('Interleaved or unverified model streams; rerun the case');
  }
  return { schemaVersion: 'aikido-eval-host-result/1', host: request.host, output: result.output,
    model: resultModel, connection: resultConnection,
    servedModels: [...new Set(served.map(item => item.provider ? `${item.provider}/${item.model}` : item.model))], inputTokens: usage.inputTokens, outputTokens: usage.outputTokens,
    toolNames: toolTrace.map(call => call.name), toolTrace, usageComplete: true, toolTraceComplete: true };
}

function main() {
  const request = JSON.parse(readFileSync(0, 'utf8'));
  const evaluation = loadEvaluation(request.evaluationId);
  validateRequest(request, evaluation);
  const probe = process.env.AIKIDO_EVAL_PROBE;
  if (!probe) throw new Error('AIKIDO_EVAL_PROBE must identify the local Core Agent probe');
  const child = spawnSync(process.execPath, [realpathSync(probe), request.caseId, request.evaluationId], {
    encoding: 'utf8', env: { ...process.env, AIKIDO_LOCAL_EVAL_TRACE: '1' }, timeout: 1900000, maxBuffer: 8 * 1024 * 1024,
  });
  if (child.error) throw child.error;
  if (child.status !== 0) throw new Error(`Local probe failed: ${child.stderr || child.signal || child.status}`);
  const lines = child.stdout.trim().split('\n');
  const summary = JSON.parse(lines.at(-1));
  const reportPath = realpathSync(summary.result);
  const report = JSON.parse(readFileSync(reportPath, 'utf8'));
  const evidence = JSON.parse(readFileSync(join(dirname(reportPath), 'tool-evidence.json'), 'utf8'));
  process.stdout.write(`${JSON.stringify(hostResult(request, report, evidence))}\n`);
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  try { main(); } catch (error) { process.stderr.write(`Local evaluation adapter: ${error.message}\n`); process.exitCode = 1; }
}
