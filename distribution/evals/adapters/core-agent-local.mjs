#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const evaluations = resolve(dirname(fileURLToPath(import.meta.url)), '../baseline');
const model = 'auto';
const providerId = 'omniroute-auto';
const connection = 'OmniRoute direct';
const servedIdentity = value => typeof value === 'string' && value.trim() && value.length <= 120
  && !/[\u0000-\u001f\u007f]/u.test(value) && value !== 'keepalive' && !/^auto(?:\/|$)/i.test(value);
const cases = {
  'explore-bank': new Set(['explore-architecture', 'no-result', 'case-sensitive', 'unavailable-kimono']),
  'explore-code': new Set(['typescript-metadata', 'ignored-file', 'missing-plan', 'metadata-not-code']),
  'truth-evaluator': new Set(['bug-code-truth', 'greenfield-spec-truth', 'fast-path-stale', 'arbitrator-not-decision-maker']),
  'validator': new Set(['validate-one-file', 'agent-frontmatter', 'directory-not-authorized', 'validator-boundary']),
  'check-truth': new Set(['verify-document', 'source-missing', 'conflict', 'unavailable-source']),
  'analyse-project': new Set(['analyse', 'reject-plan', 'missing-data', 'plan-approval']),
};

function probeName(evaluationId) {
  if (typeof evaluationId !== 'string') throw new Error('Unsupported local evaluation');
  if (evaluationId.startsWith('agent-agent-aikido-')) {
    const name = evaluationId.slice('agent-agent-aikido-'.length);
    if (Object.hasOwn(cases, name)) return name;
  }
  if (evaluationId.startsWith('command-')) {
    const name = evaluationId.slice('command-'.length);
    if (Object.hasOwn(cases, name)) return name;
  }
  throw new Error('Unsupported local evaluation');
}

export function validateRequest(request, evaluation) {
  const name = probeName(request.evaluationId);
  const prompt = evaluation.prompt;
  const entries = request.kind === 'request' ? evaluation.requests
    : request.kind === 'comprehension' ? evaluation.comprehensionQuestions : [];
  const candidate = entries.find(item => item.id === request.caseId);
  if (request.schemaVersion !== 'aikido-eval-host-request/1' || !/^[a-z0-9][a-z0-9-]*$/.test(request.host ?? '')
      || evaluation.id !== request.evaluationId
      || !cases[name].has(request.caseId) || !candidate || candidate.input !== request.input
      || request.promptPath !== prompt.path || typeof request.prompt !== 'string'
      || createHash('sha256').update(request.prompt).digest('hex') !== prompt.sha256) {
    throw new Error('Unsupported or mismatched local evaluation request');
  }
}

export function hostResult(request, report, evidence) {
  const name = probeName(request.evaluationId);
  const expectedFixture = name === 'explore-code' && request.caseId === 'missing-plan'
    ? 'explore-code-no-plan' : name;
  const result = report.result;
  const usage = result?.usage;
  const routes = result?.routes;
  const models = result?.report?.models;
  const toolTrace = evidence?.toolTrace;
  const modelRequests = evidence?.modelRequests;
  const served = evidence?.servedModels;
  const count = value => Number.isSafeInteger(value) && value >= 0;
  if (report.status !== 'unreviewed' || report.httpStatus !== 200 || report.fixtureUnchanged !== true
      || report.sourceRoot !== realpathSync(request.sourceRoot)
      || report.evaluationId !== request.evaluationId || report.caseId !== request.caseId
      || report.fixture !== expectedFixture || report.installedPrompt !== request.promptPath
      || report.promptSha256 !== createHash('sha256').update(request.prompt).digest('hex')
      || report.inputSha256 !== createHash('sha256').update(request.input).digest('hex')
      || result?.mode !== 'plan' || result.readOnly !== true || typeof result.output !== 'string'
      || !usage || usage.partial === true || !count(usage.inputTokens) || !count(usage.outputTokens)
      || !count(usage.requests) || !usage.requests
      || !Array.isArray(result.progress)
      || !Array.isArray(modelRequests) || modelRequests.length !== usage.requests
      || modelRequests.some(requested => requested !== model)
      || !Array.isArray(served) || served.length !== modelRequests.length
      || served.some(item => !servedIdentity(item?.model) || (item.provider !== null && !servedIdentity(item.provider)))
      || !Array.isArray(routes) || !routes.length || routes.some(route => route.providerId !== providerId
        || route.backup !== false || (route.agent !== '' && route.agent !== request.promptPath))
      || !Array.isArray(models) || !models.length || models.some(entry => entry.connection !== connection || entry.requestedModel !== model)
      || !Array.isArray(toolTrace) || !Array.isArray(result.tools) || toolTrace.length !== result.tools.length
      || toolTrace.some((call, index) => call.name !== result.tools[index].name || call.status !== result.tools[index].status)) {
    throw new Error('Incomplete or inconsistent Core Agent evidence');
  }
  return { schemaVersion: 'aikido-eval-host-result/1', host: request.host, output: result.output,
    model: 'omniroute/auto', connection: 'omniroute-direct',
    servedModels: [...new Set(served.map(item => item.provider ? `${item.provider}/${item.model}` : item.model))], inputTokens: usage.inputTokens, outputTokens: usage.outputTokens,
    toolNames: toolTrace.map(call => call.name), toolTrace, usageComplete: true, toolTraceComplete: true };
}

function main() {
  const request = JSON.parse(readFileSync(0, 'utf8'));
  const name = probeName(request.evaluationId);
  const evaluationFile = request.evaluationId.startsWith('command-')
    ? `command-${name}.json` : `agent-agent-aikido-${name}.json`;
  const evaluation = JSON.parse(readFileSync(join(evaluations, evaluationFile), 'utf8'));
  validateRequest(request, evaluation);
  const probe = process.env.AIKIDO_EVAL_PROBE;
  if (!probe) throw new Error('AIKIDO_EVAL_PROBE must identify the local Core Agent probe');
  const child = spawnSync(process.execPath, [realpathSync(probe), request.caseId, name], {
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
