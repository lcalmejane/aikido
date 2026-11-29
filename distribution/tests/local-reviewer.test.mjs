import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { boundCall, parseDecision, review } from '../evals/adapters/local-reviewer.mjs';

const request = { schemaVersion: 'aikido-eval-review-request/1', prompt: 'instructions',
  input: 'question', output: 'answer', expected: { rubric: 'explain the answer' },
  toolNames: ['read'], toolTrace: [{ name: 'read', status: 'ok', input: {}, output: 'evidence' }] };
const decision = { passed: true, evidenceSufficient: true, findings: ['Supported by the read.'], citations: [0] };

test('rejects invalid, unsupported and out-of-range review decisions', () => {
  for (const value of ['not json', JSON.stringify({ ...decision, evidenceSufficient: false }),
    JSON.stringify({ ...decision, citations: [1] }), JSON.stringify({ ...decision, findings: [] }),
    `extra\n\`\`\`json\n${JSON.stringify(decision)}\n\`\`\``]) {
    assert.throws(() => parseDecision(value, 1), /reviewer|JSON/i);
  }
  assert.deepEqual(parseDecision(`\`\`\`json\n${JSON.stringify(decision)}\n\`\`\``, 1), decision);
  assert.throws(() => parseDecision('```json\n{"passed":true,"evidenceSufficient":true,"findings":[],"citations":[0]}\n```', 1),
    /Invalid reviewer decision/);
});

test('reviewer uses the local model and stores private evidence with an artifact id', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'aikido-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const fetcher = async (url, options) => {
    assert.equal(url, 'http://127.0.0.1:20128/v1/chat/completions');
    assert.equal(options.headers.authorization, 'Bearer test-key');
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'auto');
    assert.equal(body.max_tokens, 4096);
    assert.equal(body.response_format.type, 'json_object');
    assert.equal(body.tools, undefined);
    assert.deepEqual(JSON.parse(body.messages[1].content).toolTrace, [{ ...request.toolTrace[0], index: 0 }]);
    return Response.json({ model: 'qwen/qwen3-vl-plus:free', choices: [{ finish_reason: 'stop',
      message: { content: JSON.stringify(decision) } }], usage: { prompt_tokens: 10, completion_tokens: 5 } });
  };
  const result = await review(request, { evidenceDir: dir, fetcher, apiKey: 'test-key' });
  assert.equal(result.passed, true);
  assert.equal(result.schemaVersion, 'aikido-eval-review-result/1');
  assert.equal(result.status, 'reviewed');
  assert.ok(result.limitations.includes('observed-false-positive-on-zig-missing-plan'));
  const path = join(dir, `${result.artifact}.json`);
  assert.equal(statSync(path).mode & 0o077, 0);
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')).decision, decision);
  await assert.rejects(review(request, { evidenceDir: dir, apiKey: "test-key",
    fetcher: async () => Response.json({ error: 'unavailable' }, { status: 503 }) }), /HTTP 503/);
  await assert.rejects(review(request, { evidenceDir: dir, apiKey: "test-key",
    fetcher: async () => Response.json({ model: 'prism-ml/bonsai-27b',
      choices: [{ finish_reason: 'stop', message: { content: 'invalid' } }] }) }), /local diagnostic/);
  const failure = readdirSync(dir).find(name => name.startsWith('review-error-'));
  assert.equal(JSON.parse(readFileSync(join(dir, failure), 'utf8')).message.content, 'invalid');
});

test('reviewer corrects an answer given as the agent before accepting a decision', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'aikido-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sizes = [];
  const fetcher = async (url, options) => {
    const body = JSON.parse(options.body);
    sizes.push(body.messages.length);
    const content = sizes.length === 1 ? 'Je vais lister les plans.' : JSON.stringify(decision);
    return Response.json({ model: 'qwen/qwen3:free', choices: [{ finish_reason: 'stop', message: { content } }] });
  };
  const result = await review(request, { evidenceDir: dir, fetcher, apiKey: 'test-key' });
  assert.equal(result.status, 'reviewed');
  assert.deepEqual(sizes, [2, 4]);
});

test('a failing verdict drops out-of-range citations; a passing one still rejects them', () => {
  const base = { evidenceSufficient: true, findings: ['x'] };
  assert.deepEqual(parseDecision(JSON.stringify({ ...base, passed: false, citations: [0, 3] }), 1).citations, [0]);
  assert.throws(() => parseDecision(JSON.stringify({ ...base, passed: true, citations: [3] }), 1), /Invalid reviewer decision/);
});

test('reviewer retries without response_format when the provider rejects it', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'aikido-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const formats = [];
  const fetcher = async (url, options) => {
    const body = JSON.parse(options.body);
    formats.push(body.response_format?.type ?? null);
    if (body.response_format) return Response.json({ error: { message: 'Invalid parameter: text.format' } }, { status: 400 });
    return Response.json({ model: 'edge0_35b', choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(decision) } }] });
  };
  const result = await review(request, { evidenceDir: dir, fetcher, apiKey: 'test-key' });
  assert.equal(result.status, 'reviewed');
  assert.deepEqual(formats, ['json_object', null]);
});

test('a malformed JSON verdict is re-emitted without the failing template', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'aikido-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const prompts = [];
  const fetcher = async (url, options) => {
    const body = JSON.parse(options.body);
    prompts.push(body.messages.at(-1).content);
    const content = prompts.length === 1 ? '{"passed":true,"evidenceSufficient":true,"findings":[' : JSON.stringify(decision);
    return Response.json({ model: 'qwen/qwen3:free', choices: [{ finish_reason: 'stop', message: { content } }] });
  };
  const result = await review(request, { evidenceDir: dir, fetcher, apiKey: 'test-key' });
  assert.equal(result.passed, true);
  assert.match(prompts[1], /Re-emit the same verdict/);
  assert.doesNotMatch(prompts[1], /"passed":false/);
});

test('a garbled end of the fixed review object is read field by field', () => {
  const fixed = parseDecision('{"passed":true,"evidenceSufficient":true,"citations":[0],"findings":["Supported."' + ',"]}', 1);
  assert.deepEqual(fixed.findings, ['Supported.']);
  const cut = parseDecision('{"passed":false,"evidenceSufficient":true,"findings":["Wrong tool."' + ',"]}', 1);
  assert.deepEqual([cut.passed, cut.citations], [false, []]);
  const quote = parseDecision('{"passed":false,"evidenceSufficient":true,"findings":["Out of scope."]' + ',citations":[0]}', 1);
  assert.deepEqual(quote.citations, [0]);
  const bare = parseDecision('{"passed":false,"evidenceSufficient":false,"findings":["Too many reads."' + ',citations:[0]}', 1);
  assert.deepEqual(bare.citations, [0]);
  const doubled = parseDecision('{"passed":true,"evidenceSufficient":true,"findings":["Scoped."' + '"],"citations":[0]}', 1);
  assert.deepEqual(doubled.findings, ['Scoped.']);
  assert.throws(() => parseDecision('{"passed":true,"findings":["x",', 1), /not JSON/);
  assert.deepEqual(parseDecision('{"passed":false,"evidenceSufficient":true,"findings":["Out of scope."]}', 1).citations, []);
  assert.throws(() => parseDecision('{"passed":true,"evidenceSufficient":true,"findings":["Ok."]}', 1), /Invalid reviewer decision/);
});

test('tool outputs sent to the reviewer are bounded and marked', () => {
  const call = boundCall({ name: 'read', status: 'ok', input: {}, output: 'x'.repeat(50), index: 0 }, 10);
  assert.match(call.output, /^x{10}… \[truncated for review: 40 more characters\]$/);
  assert.equal(boundCall({ name: 'read', output: 'short' }, 10).output, 'short');
});
