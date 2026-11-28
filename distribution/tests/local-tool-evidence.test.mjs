import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { collectToolEvidence } from '../evals/adapters/local-tool-evidence.mjs';
import { startEvidenceProxy } from '../evals/adapters/local-evidence-proxy.mjs';

const request = () => ({ messages: [
  { role: 'assistant', tool_calls: [{ id: 'one', type: 'function', function: {
    name: 'workspace_read', arguments: '{"path":"source.txt"}',
  } }] },
  { role: 'tool', tool_call_id: 'one', content: '{"content":"evidence"}' },
] });

test('collects requested tool inputs and delivered results without duplicating conversation history', () => {
  assert.deepEqual(collectToolEvidence([request(), request()], [
    { name: 'workspace_read', status: 'ok', path: 'source.txt', result: '{"content":"evidence"}' },
  ]), [{
    name: 'workspace_read', input: { path: 'source.txt' }, output: '{"content":"evidence"}', status: 'ok',
  }]);
  assert.deepEqual(collectToolEvidence([{ messages: [] }], []), []);
});

test('rejects missing, conflicting or mismatched tool evidence', () => {
  const incomplete = request();
  incomplete.messages.pop();
  assert.throws(() => collectToolEvidence([incomplete], []), /Incomplete tool conversation/);
  const conflict = request();
  conflict.messages[1].content = 'different';
  assert.throws(() => collectToolEvidence([request(), conflict], []), /Conflicting tool evidence/);
  assert.throws(() => collectToolEvidence([request()], []), /count does not match/);
  assert.throws(() => collectToolEvidence([request()], [{ name: 'workspace_write', status: 'ok' }]),
    /unmatched tool evidence/);
  assert.throws(() => collectToolEvidence([{ messages: [{ role: 'tool', tool_call_id: 'unknown', content: '' }] }], []),
    /Unmatched tool result/);
});

test('matches reordered nested calls only when host evidence identifies each result', () => {
  const nested = { messages: [
    { role: 'assistant', tool_calls: [
      { id: 'child', type: 'function', function: { name: 'workspace_read', arguments: '{"path":"source.txt"}' } },
      { id: 'parent', type: 'function', function: { name: 'agent_delegate', arguments: '{"agent":"agent.md"}' } },
    ] },
    { role: 'tool', tool_call_id: 'child', content: '{"content":"evidence"}' },
    { role: 'tool', tool_call_id: 'parent', content: '{"output":"done"}' },
  ] };
  const host = [
    { name: 'agent_delegate', status: 'ok', path: 'agent.md', result: 'done' },
    { name: 'workspace_read', status: 'ok', path: 'source.txt', result: '{"content":"evidence"}' },
  ];
  assert.deepEqual(collectToolEvidence([nested], host).map(call => call.name), ['agent_delegate', 'workspace_read']);
  const ambiguous = structuredClone(nested);
  ambiguous.messages[0].tool_calls.push({ id: 'other', type: 'function',
    function: { name: 'workspace_read', arguments: '{"path":"other.txt"}' } });
  ambiguous.messages.push({ role: 'tool', tool_call_id: 'other', content: '{"content":"evidence"}' });
  const noPath = { name: 'workspace_read', status: 'ok', result: '{"content":"evidence"}' };
  assert.throws(() => collectToolEvidence([ambiguous], [host[0], noPath, noPath]), /Ambiguous/);
  assert.throws(() => collectToolEvidence([nested], [{ ...host[0], result: 'different' }, host[1]]), /unmatched/);
  const truncated = [host[0], { ...host[1], result: '{"content":"evi…', truncated: true }];
  assert.equal(collectToolEvidence([nested], truncated)[1].output, '{"content":"evidence"}');
  assert.throws(() => collectToolEvidence([nested], [host[0], { ...truncated[1], truncated: false }]), /unmatched/);
});

test('local proxy forwards model requests and retains only tool conversation evidence', async t => {
  const upstream = createServer((req, res) => {
    assert.equal(req.url, '/v1/chat/completions');
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end('data: [DONE]\n\n');
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => upstream.close(resolve)));
  await assert.rejects(startEvidenceProxy('http://example.com/v1'), /local HTTP/);
  const proxy = await startEvidenceProxy(`http://127.0.0.1:${upstream.address().port}/v1`);
  t.after(() => proxy.close());
  const payload = { model: 'local-model', messages: [{ role: 'user', content: 'not captured' }, ...request().messages] };
  const response = await fetch(`${proxy.url}/chat/completions`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  });
  assert.equal(await response.text(), 'data: [DONE]\n\n');
  assert.deepEqual(proxy.requests, [{ model: 'local-model', ...request() }]);
});
