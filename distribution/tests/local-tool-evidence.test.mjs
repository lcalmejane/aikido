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
  assert.deepEqual(proxy.requests, [{ model: 'local-model', ...request(), contentStreams: 0 }]);
});

test('local proxy records the model actually served by OmniRoute auto', async t => {
  const replies = [
    [{ 'content-type': 'text/event-stream' }, 'data: {"id":"chatcmpl-keepalive","model":"keepalive","choices":[]}\n\ndata: {"model":"qwen/qwen3:free","choices":[]}\n\ndata: [DONE]\n\n'],
    [{ 'content-type': 'application/json', 'x-omniroute-model': 'glm-4.6', 'x-omniroute-provider': 'xkiro' }, '{"model":"auto"}'],
    [{ 'content-type': 'application/json' }, '{"id":"x","model":"mistral-small"}'],
  ];
  const upstream = createServer((req, res) => {
    const [headers, body] = replies.shift();
    res.writeHead(200, headers);
    res.end(body);
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => upstream.close(resolve)));
  const proxy = await startEvidenceProxy(`http://127.0.0.1:${upstream.address().port}/v1`);
  t.after(() => proxy.close());
  for (let index = 0; index < 3; index += 1) {
    const response = await fetch(`${proxy.url}/chat/completions`, { method: 'POST',
      headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'auto', messages: [] }) });
    await response.text();
  }
  assert.deepEqual(proxy.requests.map(item => [item.servedModel, item.servedProvider]),
    [['qwen/qwen3:free', undefined], ['glm-4.6', 'xkiro'], ['mistral-small', undefined]]);
});

test('local proxy counts content streams so interleaved responses are detectable', async t => {
  const frame = (id, text) => `data: ${JSON.stringify({ id, model: 'qwen/qwen3:free', choices: [{ index: 0, delta: { content: text } }] })}\n\n`;
  const bodies = [frame('a', 'Le ') + frame('b', 'Le ') + frame('a', 'chat') + 'data: [DONE]\n\n', frame('a', 'Le chat') + 'data: [DONE]\n\n'];
  const upstream = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.end(bodies.shift()); });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => upstream.close(resolve)));
  const proxy = await startEvidenceProxy(`http://127.0.0.1:${upstream.address().port}/v1`);
  t.after(() => proxy.close());
  for (let index = 0; index < 2; index += 1) {
    const response = await fetch(`${proxy.url}/chat/completions`, { method: 'POST',
      headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'auto', messages: [] }) });
    await response.text();
  }
  assert.deepEqual(proxy.requests.map(entry => entry.contentStreams), [2, 1]);
});

test('a host tool that records no result still matches its captured call by name', () => {
  const requests = [{ messages: [
    { role: 'assistant', tool_calls: [{ id: 't1', type: 'function', function: { name: 'update_todo_list', arguments: '{"items":[]}' } }] },
    { role: 'tool', tool_call_id: 't1', content: '{"items":[]}' }] }];
  const [call] = collectToolEvidence(requests, [{ name: 'update_todo_list', status: 'ok' }]);
  assert.equal(call.name, 'update_todo_list');
  assert.throws(() => collectToolEvidence(requests, [{ name: 'workspace_read', status: 'ok' }]), /unmatched/);
});

test('a provider that hides its model is recorded as undisclosed with its provider', async t => {
  const upstream = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json', 'x-omniroute-model': 'auto', 'x-omniroute-provider': 'm365copilot' });
    res.end('{"model":"auto","choices":[]}');
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => upstream.close(resolve)));
  const proxy = await startEvidenceProxy(`http://127.0.0.1:${upstream.address().port}/v1`);
  t.after(() => proxy.close());
  const response = await fetch(`${proxy.url}/chat/completions`, { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'auto', messages: [] }) });
  await response.text();
  assert.equal(proxy.requests[0].servedModel, 'undisclosed');
  assert.equal(proxy.requests[0].servedProvider, 'm365copilot');
});

test('a keepalive-first stream without headers is identified by its completion id prefix', async t => {
  const upstream = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end('data: {"id":"chatcmpl-keepalive","model":"keepalive","choices":[]}\n\ndata: {"id":"chatcmpl-copilot-m365-1","model":"auto","choices":[{"index":0,"delta":{"content":"OK"}}]}\n\ndata: [DONE]\n\n');
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => upstream.close(resolve)));
  const proxy = await startEvidenceProxy(`http://127.0.0.1:${upstream.address().port}/v1`);
  t.after(() => proxy.close());
  const response = await fetch(`${proxy.url}/chat/completions`, { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'auto', messages: [] }) });
  await response.text();
  assert.equal(proxy.requests[0].servedModel, 'undisclosed');
  assert.equal(proxy.requests[0].servedProvider, 'm365copilot');
  assert.deepEqual(proxy.diagnostics, []);
});

test('a call with unparseable arguments answered by the host error is not executed evidence', () => {
  const requests = [{ messages: [
    { role: 'assistant', tool_calls: [{ id: 'bad', type: 'function', function: { name: 'workspace_list', arguments: '{"path": "src"' } }] },
    { role: 'tool', tool_call_id: 'bad', content: '{"error":"Arguments JSON invalides : appel non exécuté."}' }] }];
  assert.deepEqual(collectToolEvidence(requests, []), []);
  requests[0].messages[1].content = '{"entries":[]}';
  assert.throws(() => collectToolEvidence(requests, []), /Invalid tool arguments/);
});

test('the bench round cap answers past maxRounds without calling the model', async t => {
  let upstreamCalls = 0;
  const upstream = createServer((req, res) => { upstreamCalls++; res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"model":"m","choices":[]}'); });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => upstream.close(resolve)));
  const proxy = await startEvidenceProxy(`http://127.0.0.1:${upstream.address().port}/v1`, { maxRounds: 1 });
  t.after(() => proxy.close());
  const send = stream => fetch(`${proxy.url}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'm', stream, messages: [] }) }).then(response => response.text());
  await send(false);
  const capped = await send(true);
  assert.equal(upstreamCalls, 1);
  assert.match(capped, /Limite de 1 tours atteinte/);
  assert.equal(proxy.requests[1].capped, true);
  assert.equal(proxy.requests[1].servedModel, 'bench-round-limit');
});
