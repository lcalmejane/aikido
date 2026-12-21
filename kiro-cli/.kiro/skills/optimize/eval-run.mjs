#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isPrivateTaskStorePathWithin } from './_shared/structure/scripts/lib/private-task-store.mjs';

const FILE = fileURLToPath(import.meta.url);
const digest = value => createHash('sha256').update(value).digest('hex');
const safeId = /^[a-z0-9][a-z0-9-]*$/;
const measuredPrompts = [
  'command-init-aikido', 'command-maj-aikido', 'command-analyse-project',
  'command-check-truth', 'agent-agent-aikido-explore-bank',
];

function publicFile(root, path) {
  if (typeof path !== 'string' || isAbsolute(path) || path.includes('\\')
      || path.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error(`Unsafe evaluation prompt path: ${path}`);
  }
  const file = resolve(root, path);
  const rel = relative(root, realpathSync(file));
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)
      || lstatSync(file).isSymbolicLink() || isPrivateTaskStorePathWithin(root, path)
      || isPrivateTaskStorePathWithin(root, rel)) {
    throw new Error(`Unsafe evaluation prompt path: ${path}`);
  }
  return file;
}

function validateCase(item, label) {
  const stringList = value => Array.isArray(value)
    && value.every(text => typeof text === 'string' && text.trim());
  if (!item || !safeId.test(item.id ?? '') || typeof item.input !== 'string' || !item.input.trim()
      || !stringList(item.expected?.contains)
      || !stringList(item.expected.excludes) || !stringList(item.expected.requiredTools)
      || !stringList(item.expected.excludedTools) || typeof item.expected.json !== 'boolean'
      || typeof item.expected.rubric !== 'string' || !item.expected.rubric.trim()) {
    throw new Error(`Invalid evaluation case: ${label}`);
  }
}

export function loadEvaluation(root, file) {
  const resolvedRoot = realpathSync(root);
  const data = JSON.parse(readFileSync(file, 'utf8'));
  if (data.schemaVersion !== 'aikido-evaluation/1' || data.status !== 'ready'
      || !safeId.test(data.id ?? '') || !['command', 'agent', 'skill'].includes(data.prompt?.kind)
      || !safeId.test(data.prompt?.name ?? '') || !/^[a-f0-9]{64}$/.test(data.prompt?.sha256 ?? '')
      || data.id !== `${data.prompt.kind}-${data.prompt.name}`
      || !Array.isArray(data.requests) || data.requests.length < 3 || data.requests.length > 5
      || !Array.isArray(data.comprehensionQuestions) || !data.comprehensionQuestions.length) {
    throw new Error(`Incomplete evaluation: ${file}`);
  }
  const cases = [...data.requests, ...data.comprehensionQuestions];
  for (const item of cases) validateCase(item, data.id);
  if (new Set(cases.map(item => item.id)).size !== cases.length) {
    throw new Error(`Duplicate evaluation case: ${data.id}`);
  }
  const prompt = readFileSync(publicFile(resolvedRoot, data.prompt.path));
  if (digest(prompt) !== data.prompt.sha256) throw new Error(`Evaluation prompt fingerprint mismatch: ${data.id}`);
  return { data, prompt: prompt.toString('utf8') };
}

function hostResult(result, host) {
  if (!result || result.schemaVersion !== 'aikido-eval-host-result/1' || result.host !== host
      || typeof result.output !== 'string' || !Number.isSafeInteger(result.inputTokens)
      || result.inputTokens < 0 || !Number.isSafeInteger(result.outputTokens) || result.outputTokens < 0
      || result.usageComplete !== true || result.toolTraceComplete !== true
      || typeof result.model !== 'string' || !result.model.trim()
      || typeof result.connection !== 'string' || !result.connection.trim()
      || !Array.isArray(result.toolNames)
      || result.toolNames.some(value => typeof value !== 'string' || !value.trim())
      || !Array.isArray(result.toolTrace) || result.toolTrace.length !== result.toolNames.length
      || result.toolTrace.some((call, index) => !call || typeof call !== 'object' || Array.isArray(call)
        || call.name !== result.toolNames[index] || typeof call.status !== 'string' || !call.status.trim()
        || !call.input || typeof call.input !== 'object' || Array.isArray(call.input)
        || typeof call.output !== 'string')
      || (result.servedModels !== undefined && (!Array.isArray(result.servedModels) || !result.servedModels.length
        || result.servedModels.some(value => typeof value !== 'string' || !value.trim())))) {
    throw new Error(`Invalid evaluation host result: ${host}`);
  }
  return result;
}

export function runEvaluation({ root, file, host, adapter, reviewer }) {
  if (!safeId.test(host ?? '') || typeof adapter !== 'function' || typeof reviewer !== 'function') {
    throw new Error('A host, adapter and independent reviewer are required');
  }
  const resolvedRoot = realpathSync(root);
  const { data, prompt } = loadEvaluation(resolvedRoot, file);
  const promptFile = publicFile(resolvedRoot, data.prompt.path);
  const checkPrompt = () => {
    if (digest(readFileSync(promptFile)) !== data.prompt.sha256) {
      throw new Error(`Evaluation prompt changed during execution: ${data.id}`);
    }
  };
  let executor;
  const run = (item, kind) => {
    checkPrompt();
    const result = hostResult(adapter({
      schemaVersion: 'aikido-eval-host-request/1', host, prompt,
      sourceRoot: resolvedRoot, promptPath: data.prompt.path, evaluationId: data.id,
      caseId: item.id, input: item.input, kind,
    }), host);
    checkPrompt();
    if (executor && (executor.model !== result.model || executor.connection !== result.connection)) {
      throw new Error('Evaluation adapter changed model or connection');
    }
    executor ??= { model: result.model, connection: result.connection };
    let jsonValid = true;
    if (item.expected.json) {
      try { JSON.parse(result.output); } catch { jsonValid = false; }
    }
    const checksPassed = jsonValid && item.expected.contains.every(text => result.output.includes(text))
      && item.expected.excludes.every(text => !result.output.includes(text))
      && item.expected.requiredTools.every(tool => result.toolNames.includes(tool))
      && item.expected.excludedTools.every(tool => !result.toolNames.includes(tool));
    const review = reviewer({ schemaVersion: 'aikido-eval-review-request/1', host,
      prompt, input: item.input, output: result.output, toolNames: result.toolNames, toolTrace: result.toolTrace,
      expected: item.expected });
    checkPrompt();
    if (!review || review.schemaVersion !== 'aikido-eval-review-result/1'
        || review.status !== 'reviewed' || typeof review.passed !== 'boolean'
        || !safeId.test(review.reviewerId ?? '')
        || (review.artifact !== undefined && !safeId.test(review.artifact))
        || (review.limitations !== undefined && (!Array.isArray(review.limitations)
          || review.limitations.some(item => typeof item !== 'string' || !item.trim())))) {
      throw new Error('Invalid independent evaluation review');
    }
    return { id: item.id, kind, caseSha256: digest(JSON.stringify(item)),
      passed: checksPassed && review.passed, checksPassed, reviewPassed: review.passed, reviewerId: review.reviewerId,
      ...(review.artifact === undefined ? {} : { reviewArtifact: review.artifact }),
      ...(review.limitations === undefined ? {} : { reviewLimitations: review.limitations }),
      model: result.model, connection: result.connection, inputTokens: result.inputTokens,
      outputTokens: result.outputTokens, toolCalls: result.toolNames.length,
      ...(result.servedModels === undefined ? {} : { servedModels: result.servedModels }) };
  };
  return {
    schemaVersion: 'aikido-evaluation-result/1', host, evaluationId: data.id,
    prompt: data.prompt, cases: [
      ...data.requests.map(item => run(item, 'request')),
      ...data.comprehensionQuestions.map(item => run(item, 'comprehension')),
    ],
    limitations: ['results-depend-on-adapter-and-reviewer-evidence'],
  };
}

const servedKey = item => JSON.stringify(item.servedModels && [...new Set(item.servedModels)].sort());

export function compareEvaluation(before, after) {
  if (before?.schemaVersion !== 'aikido-evaluation-result/1'
      || after?.schemaVersion !== before.schemaVersion || before.host !== after.host
      || before.evaluationId !== after.evaluationId || !Array.isArray(before.cases)
      || !Array.isArray(after.cases) || !before.cases.length
      || before.cases.length !== after.cases.length
      || before.cases.some((item, index) => item.id !== after.cases[index].id
        || item.kind !== after.cases[index].kind || item.caseSha256 !== after.cases[index].caseSha256
        || !safeId.test(item.reviewerId ?? '') || item.reviewerId !== after.cases[index].reviewerId
        || typeof item.model !== 'string' || !item.model.trim() || item.model !== after.cases[index].model
        || typeof item.connection !== 'string' || !item.connection.trim()
        || item.connection !== after.cases[index].connection
        || servedKey(item) !== servedKey(after.cases[index])
        || !/^[a-f0-9]{64}$/.test(item.caseSha256 ?? '') || typeof item.passed !== 'boolean'
        || typeof after.cases[index].passed !== 'boolean'
        || [item, after.cases[index]].some(value => typeof value.checksPassed !== 'boolean'
          || typeof value.reviewPassed !== 'boolean' || value.passed !== (value.checksPassed && value.reviewPassed))
        || ![item.inputTokens, item.outputTokens, after.cases[index].inputTokens,
          after.cases[index].outputTokens, item.toolCalls, after.cases[index].toolCalls]
          .every(value => Number.isSafeInteger(value) && value >= 0))) {
    throw new Error('Incompatible evaluation results');
  }
  const count = result => result.cases.filter(item => item.passed).length;
  const tokens = result => result.cases.reduce((sum, item) => sum + item.inputTokens + item.outputTokens, 0);
  const beforePassed = count(before), afterPassed = count(after);
  const beforeTokens = tokens(before), afterTokens = tokens(after);
  return { accepted: afterPassed >= beforePassed && afterTokens < beforeTokens,
    beforePassed, afterPassed, beforeTokens, afterTokens };
}

export function runSuite({ root, file, host, adapter, reviewer }) {
  const resolvedRoot = realpathSync(root);
  const directory = realpathSync(dirname(file));
  const suite = JSON.parse(readFileSync(file, 'utf8'));
  if (suite.schemaVersion !== 'aikido-evaluation-suite/1'
      || !Array.isArray(suite.evaluations) || !suite.evaluations.length
      || !Array.isArray(suite.scenarios) || suite.scenarios.length !== measuredPrompts.length) {
    throw new Error('Invalid evaluation suite');
  }
  const files = suite.evaluations.map(path => publicFile(directory, path));
  const entries = files.map(path => loadEvaluation(resolvedRoot, path).data);
  const catalog = JSON.parse(readFileSync(publicFile(resolvedRoot, 'distribution/catalog.json'), 'utf8'));
  const catalogEntries = [
    ...catalog.commands.map(item => [`command-${item.name}`, item.source]),
    ...catalog.agents.map(item => [`agent-${item.name}`, item.source]),
    ...catalog.systemSkills.map(item => [`skill-${item.name}`, `${item.source}/SKILL.md`]),
  ];
  const sources = new Map(catalogEntries);
  const expected = catalogEntries.map(item => item[0]).sort();
  const actual = entries.map(item => item.id).sort();
  if (sources.size !== catalogEntries.length || new Set(actual).size !== actual.length
      || JSON.stringify(expected) !== JSON.stringify(actual)
      || entries.some(item => item.prompt.path !== sources.get(item.id))) {
    throw new Error('Evaluation suite does not cover the source catalog exactly');
  }
  const byId = new Map(entries.map(item => [item.id, item]));
  if (new Set(suite.scenarios.map(item => item?.evaluationId)).size !== measuredPrompts.length
      || suite.scenarios.some(item => !measuredPrompts.includes(item?.evaluationId)
        || !byId.get(item.evaluationId)?.requests.some(request => request.id === item.caseId))) {
    throw new Error('Suite must select one request for each of the five measurement scenarios');
  }
  let executor;
  const checkedAdapter = request => {
    const result = hostResult(adapter(request), host);
    if (executor && (result.model !== executor.model || result.connection !== executor.connection)) {
      throw new Error('Evaluation suite changed model or connection');
    }
    executor ??= { model: result.model, connection: result.connection };
    return result;
  };
  const results = files.map(path => runEvaluation({ root: resolvedRoot, file: path, host, adapter: checkedAdapter, reviewer }));
  const measured = suite.scenarios.map(item => {
    const result = results.find(entry => entry.evaluationId === item.evaluationId);
    return { evaluationId: item.evaluationId, ...result.cases.find(entry => entry.id === item.caseId) };
  });
  return { schemaVersion: 'aikido-evaluation-suite-result/1', host,
    model: executor.model, connection: executor.connection, catalogSha256: digest(JSON.stringify(expected)),
    results, scenarios: measured,
    limitations: ['results-depend-on-adapter-and-reviewer-evidence'] };
}

export function compareSuite(before, after) {
  if (before?.schemaVersion !== 'aikido-evaluation-suite-result/1'
      || after?.schemaVersion !== before.schemaVersion || before.host !== after.host
      || before.model !== after.model || before.connection !== after.connection
      || !/^[a-f0-9]{64}$/.test(before.catalogSha256 ?? '')
      || before.catalogSha256 !== after.catalogSha256
      || !Array.isArray(before.results) || !Array.isArray(after.results)
      || !before.results.length || before.results.length !== after.results.length
      || !Array.isArray(before.scenarios) || !Array.isArray(after.scenarios)
      || before.scenarios.length !== measuredPrompts.length || after.scenarios.length !== measuredPrompts.length
      || [before, after].some(suite => digest(JSON.stringify(suite.results.map(item => item.evaluationId).sort())) !== suite.catalogSha256
        || suite.results.some(result => result.host !== suite.host
        || !Array.isArray(result.cases)
        || result.cases.some(item => item.model !== suite.model || item.connection !== suite.connection)))) {
    throw new Error('Incompatible evaluation suites');
  }
  const afterById = new Map(after.results.map(item => [item.evaluationId, item]));
  if (afterById.size !== after.results.length
      || new Set(before.results.map(item => item.evaluationId)).size !== before.results.length) {
    throw new Error('Duplicate suite evaluation');
  }
  const comparisons = before.results.map(item => ({
    evaluationId: item.evaluationId, ...compareEvaluation(item, afterById.get(item.evaluationId)),
  }));
  const scenarios = measuredPrompts.map(evaluationId => {
    const first = before.scenarios.find(item => item.evaluationId === evaluationId);
    const second = after.scenarios.find(item => item.evaluationId === evaluationId);
    const beforeCase = before.results.find(item => item.evaluationId === evaluationId)?.cases.find(item => item.id === first?.id);
    const afterCase = afterById.get(evaluationId)?.cases.find(item => item.id === second?.id);
    if (!first || !second || !beforeCase || !afterCase || first.id !== second.id
        || beforeCase.kind !== 'request' || afterCase.kind !== 'request'
        || JSON.stringify({ evaluationId, ...beforeCase }) !== JSON.stringify(first)
        || JSON.stringify({ evaluationId, ...afterCase }) !== JSON.stringify(second)) {
      throw new Error('Incompatible measurement scenarios');
    }
    return { evaluationId, before: beforeCase, after: afterCase };
  });
  const total = (key, field) => scenarios.reduce((sum, item) => sum + item[key][field], 0);
  const beforeTokens = total('before', 'inputTokens') + total('before', 'outputTokens');
  const afterTokens = total('after', 'inputTokens') + total('after', 'outputTokens');
  return {
    accepted: comparisons.every(item => item.accepted),
    comparisons,
    measurement: { beforeTokens, afterTokens,
      beforeToolCalls: total('before', 'toolCalls'), afterToolCalls: total('after', 'toolCalls'),
      target40Percent: beforeTokens > 0 && afterTokens * 100 <= beforeTokens * 60 },
    limitations: ['results-depend-on-adapter-and-reviewer-evidence'],
  };
}

function cli(argv) {
  if (argv.length === 3 && argv[0] === '--compare') {
    const before = JSON.parse(readFileSync(resolve(argv[1]), 'utf8'));
    const after = JSON.parse(readFileSync(resolve(argv[2]), 'utf8'));
    const result = before.schemaVersion === 'aikido-evaluation-suite-result/1'
      ? compareSuite(before, after) : compareEvaluation(before, after);
    process.stdout.write(`${JSON.stringify(result)}\n`);
    if (!result.accepted) process.exitCode = 1;
    return;
  }
  if (![12, 14].includes(argv.length) || argv[0] !== '--root' || argv[2] !== '--workspace'
      || !['--evaluation', '--suite'].includes(argv[4])
      || argv[6] !== '--host' || argv[8] !== '--adapter'
      || argv[10] !== '--reviewer' || (argv.length === 14 && argv[12] !== '--out')) {
    throw new Error('Usage: eval-run.mjs --root DIR --workspace DIR --evaluation|--suite FILE --host ID --adapter FILE --reviewer FILE [--out FILE] | --compare BEFORE AFTER');
  }
  const root = realpathSync(resolve(argv[1]));
  const workspace = realpathSync(resolve(argv[3]));
  const related = (a, b) => {
    const path = relative(a, b);
    return path === '' || (path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path));
  };
  if (related(root, workspace) || related(workspace, root)) {
    throw new Error('Evaluation workspace must be separate from the source');
  }
  const adapterPath = realpathSync(resolve(argv[9]));
  const reviewerPath = realpathSync(resolve(argv[11]));
  if (adapterPath === reviewerPath || !lstatSync(adapterPath).isFile() || !lstatSync(reviewerPath).isFile()) {
    throw new Error('Evaluation adapter and reviewer must be distinct files');
  }
  if (argv.length === 14) {
    const output = resolve(argv[13]);
    realpathSync(dirname(output));
    try {
      lstatSync(output);
      throw new Error('Evaluation output already exists');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  const invoke = (path, label, request) => {
    const child = spawnSync(process.execPath, [path], {
      input: JSON.stringify(request), encoding: 'utf8', cwd: workspace, maxBuffer: 8 * 1024 * 1024,
    });
    if (child.error) throw child.error;
    if (child.status !== 0) {
      const detail = child.stderr.trim().slice(0, 2000);
      throw new Error(`Evaluation ${label} failed (${child.status ?? child.signal})${detail ? `: ${detail}` : ''}`);
    }
    return JSON.parse(child.stdout);
  };
  const options = { root, file: resolve(argv[5]), host: argv[7],
    adapter: request => invoke(adapterPath, 'adapter', request),
    reviewer: request => invoke(reviewerPath, 'reviewer', request) };
  const result = argv[4] === '--suite' ? runSuite(options) : runEvaluation(options);
  const output = `${JSON.stringify(result)}\n`;
  if (argv.length === 14) writeFileSync(resolve(argv[13]), output, { flag: 'wx' });
  else process.stdout.write(output);
}

function isCli() {
  if (!process.argv[1]) return false;
  try { return realpathSync(process.argv[1]) === realpathSync(FILE); }
  catch { return false; }
}

if (isCli()) {
  try { cli(process.argv.slice(2)); }
  catch (error) {
    process.stderr.write(`Evaluation failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}
