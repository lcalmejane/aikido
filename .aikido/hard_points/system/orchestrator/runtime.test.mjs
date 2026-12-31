import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import {
  activation, evaluate, nextBatch, parseResult,
  selectRoute, validateRequest, validateResult
} from './runtime.mjs';

const policy = JSON.parse(readFileSync(new URL('./policy.json', import.meta.url), 'utf8'));
const snapshot = () => ({
  host: 'copilot', inventory_complete: true,
  agents: [{ id: 'agent-aikido-explore-all', scope: 'scoped_orchestration' }],
  tools: [{ id: 'Task', scope: 'delegation' }],
  available_routes: [], can_select_model: true
});

test('explicit file input matches stdin and rejects incomplete flags', t => {
  const dir = mkdtempSync(join(tmpdir(), 'aikido-decision-file-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'capabilities.json');
  const data = JSON.stringify(snapshot());
  writeFileSync(file, data);
  const entry = new URL('./runtime.mjs', import.meta.url);
  const args = [entry.pathname];
  const stdin = spawnSync(process.execPath, args, { encoding: 'utf8', input: data });
  const explicit = spawnSync(process.execPath, [...args, '--input', file], { encoding: 'utf8' });
  assert.equal(explicit.status, 0, explicit.stderr);
  assert.equal(explicit.stdout, stdin.stdout);
  const invalid = spawnSync(process.execPath, [...args, '--input'], { encoding: 'utf8' });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /Usage:/);
});
const task = (options = {}) => ({ class: 'analysis', complexity: 'medium', context_tokens: 1500, ...options });
const model = (name, options = {}) => ({ model: name, connection: 'copilot', complexity: 'medium', context_tokens: 32000, ...options });
const routing = rows => [{ ...snapshot(), available_routes: rows }, structuredClone(policy)];

for (const host of policy.activation.lead_hosts) {
  test(`lead on ${host} without general coordinator`, () => {
    const result = activation({ ...snapshot(), host });
    assert.equal(result.status, 'active');
    assert.equal(result.coordination, 'lead');
    assert.equal(result.native_orchestrator, null);
  });
}
for (const host of ['claude-code', 'Claude Code', 'kiro', 'codex', 'roo-code']) {
  test(`collaborate with the native orchestrator on ${host}`, () => {
    const result = activation({ ...snapshot(), host });
    assert.equal(result.status, 'active');
    assert.equal(result.coordination, 'collaborate');
    assert.equal(result.reason, 'native_host');
  });
}
for (const host of ['unknown', '']) {
  test(`work directly (never refuse) on ${host || 'missing host'}`, () => {
    const result = activation({ ...snapshot(), host });
    assert.equal(result.status, 'active');
    assert.equal(result.coordination, 'direct');
  });
}
for (const collection of ['agents', 'tools']) {
  test(`a general orchestrator in ${collection} makes AI-KIDO collaborate, not refuse`, () => {
    const capabilities = snapshot();
    capabilities[collection].push({ id: 'native-coordinator', scope: 'general_orchestration' });
    const result = activation(capabilities);
    assert.equal(result.status, 'active');
    assert.equal(result.coordination, 'collaborate');
    assert.equal(result.reason, 'native_orchestrator_present');
    assert.equal(result.native_orchestrator.id, 'native-coordinator');
  });
  test(`unknown scope in ${collection} fails closed to collaboration`, () => {
    const capabilities = snapshot();
    capabilities[collection].push({ id: 'orchestrator' });
    const result = activation(capabilities);
    assert.equal(result.coordination, 'collaborate');
    assert.equal(result.reason, 'ambiguous_inventory');
  });
}
test('own registry entry and scoped AI-KIDO coordinators do not prevent leading', () => {
  const capabilities = snapshot();
  capabilities.agents.push({ id: policy.activation.self, scope: 'general_orchestration' });
  capabilities.agents.push({ id: 'agent-aikido-bank-populate', scope: 'scoped_orchestration' });
  assert.equal(activation(capabilities).coordination, 'lead');
});
test('partial and malformed inventories degrade to direct work, never to refusal', () => {
  for (const patch of [{ inventory_complete: false }, { tools: undefined }, { agents: undefined }]) {
    const result = activation({ ...snapshot(), ...patch });
    assert.equal(result.status, 'active');
    assert.equal(result.coordination, 'direct');
  }
  assert.equal(activation({ ...snapshot(), agents: [null] }).coordination, 'collaborate');
  assert.equal(activation({ ...snapshot(), tools: [{ id: '', scope: 'utility' }] }).coordination, 'collaborate');
  assert.throws(() => activation(null), /snapshot/);
});
test('the declared native orchestrator capability is carried into the decision', () => {
  const result = activation({ ...snapshot(), host: 'roo-code',
    native_orchestrator: { id: 'roo-orchestrator', supports_parallel: false } });
  assert.deepEqual(result.native_orchestrator, { id: 'roo-orchestrator', supports_parallel: false });
  assert.equal(activation({ ...snapshot(), host: 'kiro' }).native_orchestrator.supports_parallel, null);
});
test('a native host still gets routing and request validation', () => {
  const result = evaluate({ ...snapshot(), host: 'codex', can_select_model: false, task: task() });
  assert.equal(result.coordination, 'collaborate');
  assert.equal(result.route.status, 'selection_unsupported');
});
test('Cowork never substitutes a cheaper model for an explicitly requested route', () => {
  const [capabilities, config] = routing([
    model('requested'), model('cheaper', { complexity: 'low' })
  ]);
  const base = { ...capabilities, host: 'copilot-cowork', task: task() };
  for (const patch of [{}, { user_requested_model: true }]) {
    const result = evaluate({ ...base, ...patch }, config);
    assert.equal(result.host_profile.can_select_model, false);
    assert.equal(result.route.status, 'selection_unsupported');
  }
  const requested = { model: 'requested', connection: 'copilot' };
  const result = evaluate({ ...base, user_requested_model: true, required_route: requested }, config);
  assert.equal(result.host_profile.can_select_model, true);
  assert.equal(result.route.model, 'requested');
  assert.equal(evaluate({ ...base, user_requested_model: true,
    required_route: { model: 'missing', connection: 'copilot' } }, config).route.status, 'blocked');
  assert.equal(evaluate({ ...base, can_select_model: false, user_requested_model: true,
    required_route: requested }, config).route.status, 'selection_unsupported');
  assert.throws(() => evaluate({ ...base, user_requested_model: true, required_route: {} }, config),
    /nonempty model and connection/);
});
test('operator policy decides which hosts lead; native hosts always collaborate', () => {
  const config = structuredClone(policy);
  config.activation.lead_hosts.push('codex', 'other-harness');
  assert.equal(activation({ ...snapshot(), host: 'codex' }, config).coordination, 'collaborate');
  assert.equal(activation({ ...snapshot(), host: 'other-harness' }, config).coordination, 'lead');
  config.activation.lead_hosts = [];
  assert.equal(activation(snapshot(), config).coordination, 'direct');
});
test('no route blocks automatic selection', () => {
  assert.deepEqual(selectRoute(snapshot(), task()), { status: 'blocked', reason: 'no_eligible_route', required: 'medium' });
});
test('unsupported selection explicitly inherits without inventing a model', () => {
  const result = selectRoute({ ...snapshot(), can_select_model: false }, task());
  assert.equal(result.status, 'selection_unsupported');
  assert.equal(result.model, null);
});
test('the lowest level that matches the task wins; preference order breaks ties', () => {
  const [capabilities] = routing([model('big', { complexity: 'high' }), model('mid-b'), model('mid-a'), model('small', { complexity: 'low' })]);
  const result = selectRoute(capabilities, task());
  assert.equal(result.model, 'mid-b');
  assert.equal(result.complexity, 'medium');
  assert.equal(result.reason, 'lowest_matching_level');
  assert.equal(selectRoute(capabilities, task({ complexity: 'low' })).model, 'small');
  assert.equal(selectRoute(capabilities, task({ complexity: 'high' })).model, 'big');
});
test('an auto route lets the router decide: for auto tasks first, otherwise only as last resort', () => {
  const [capabilities] = routing([model('router', { complexity: 'auto' }), model('small', { complexity: 'low' })]);
  assert.equal(selectRoute(capabilities, task({ complexity: 'auto' })).model, 'router');
  assert.equal(selectRoute(capabilities, task({ complexity: 'low' })).model, 'small');
  const fallback = selectRoute(capabilities, task({ complexity: 'high' }));
  assert.equal(fallback.model, 'router');
  assert.equal(fallback.reason, 'router_decides');
});
test('each failed attempt climbs one level, never down', () => {
  const [capabilities] = routing([model('small', { complexity: 'low' }), model('mid'), model('big', { complexity: 'high' })]);
  assert.equal(selectRoute(capabilities, task({ complexity: 'low', attempt: 1 })).model, 'mid');
  assert.equal(selectRoute(capabilities, task({ complexity: 'low', attempt: 5 })).model, 'big');
});
test('a measured level below the success rate is skipped after min_samples; fewer samples keep it', () => {
  const [capabilities] = routing([model('flaky', { stats: { medium: { samples: 20, passed: 10 } } }), model('steady', { complexity: 'high' })]);
  assert.equal(selectRoute(capabilities, task()).model, 'steady');
  const [young] = routing([model('flaky', { stats: { medium: { samples: 3, passed: 0 } } }), model('steady', { complexity: 'high' })]);
  assert.equal(selectRoute(young, task()).model, 'flaky');
});
test('context capacity and authorization filter routes', () => {
  const [capabilities] = routing([model('short', { context_tokens: 1000 }), model('denied', { authorized: false }), model('ok')]);
  assert.equal(selectRoute(capabilities, task()).model, 'ok');
});
test('explicit model/connection is honored or blocked, never substituted', () => {
  const [capabilities] = routing([model('a'), model('b', { complexity: 'low' })]);
  assert.equal(selectRoute({ ...capabilities, required_route: { model: 'a', connection: 'copilot' } }, task({ complexity: 'low' })).model, 'a');
  assert.equal(selectRoute({ ...capabilities, required_route: { model: 'z', connection: 'copilot' } }, task()).status, 'blocked');
});
test('a route carries the host mode that applies it (Roo: model bound to a mode via its API profile)', () => {
  const [capabilities] = routing([model('a', { mode: 'code' })]);
  assert.equal(selectRoute(capabilities, task()).mode, 'code');
  assert.throws(() => selectRoute(routing([model('a', { mode: ' ' })])[0], task()), /mode/);
});
test('invalid levels, measurements and duplicate routes raise explicit errors', () => {
  assert.throws(() => selectRoute(snapshot(), task({ class: 'nope' })), /Unknown task class/);
  assert.throws(() => selectRoute(snapshot(), task({ complexity: 'huge' })), /Unknown complexity/);
  assert.throws(() => selectRoute(routing([model('a', { complexity: 'xl' })])[0], task()), /route complexity/);
  assert.throws(() => selectRoute(routing([model('a'), model('a')])[0], task()), /Duplicate/);
  assert.throws(() => selectRoute(routing([model('a', { stats: { medium: { samples: 1, passed: 2 } } })])[0], task()), /passed cannot exceed/);
});
test('CLI emits one actionable JSON object or a nonzero explicit JSON error', () => {
  const script = new URL('./runtime.mjs', import.meta.url);
  const good = spawnSync(process.execPath, [script.pathname], {
    input: JSON.stringify(snapshot()), encoding: 'utf8'
  });
  assert.equal(good.status, 0);
  assert.equal(JSON.parse(good.stdout).status, 'active');
  assert.equal(good.stderr, '');
  const bad = spawnSync(process.execPath, [script.pathname], { input: '{', encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.equal(bad.stdout, '');
  assert.equal(JSON.parse(bad.stderr).status, 'error');
});

const multiagent = () => ({
  ...snapshot(),
  supports_parallel: true,
  agents: [{
    id: 'worker', scope: 'specialist', tools_complete: true,
    tools: [{ id: 'mcp.repo/read', authorized: true }]
  }],
  tools: [
    { id: 'context.delegate', scope: 'delegation', authorized: true },
    { id: 'mcp.repo/read', scope: 'utility', authorized: true }
  ]
});
const job = (id, patch = {}) => ({
  id, depends_on: [], agent: 'worker', dispatch_tool: 'context.delegate',
  tools: ['mcp.repo/read'], resources: { read: [`repo/${id}`], write: [] },
  ...patch
});
const batch = (jobs, capabilities = multiagent()) =>
  nextBatch(capabilities, { tasks: jobs });

test('Cowork applies verified worker capabilities and keeps retained thread types', () => {
  const capabilities = {
    ...multiagent(), host: 'cowork',
    agents: [
      { id: 'worker', scope: 'specialist', tools_complete: true, tools: [{ id: 'read', authorized: true }] },
      { id: 'explore', scope: 'specialist', tools_complete: true, tools: [{ id: 'read', authorized: true }] }
    ],
    tools: [{ id: 'task', scope: 'delegation', authorized: true }]
  };
  const makeJob = (id, transport) => ({
    id, depends_on: [], tools: ['read'], resources: { read: [id], write: [] }, transport
  });
  const fresh = makeJob('fresh', {
    kind: 'agent', dispatch_tool: 'task', agent: 'worker', persona: 'agent-aikido-validator'
  });
  assert.equal(nextBatch(capabilities, { tasks: [fresh] }).assignments[0].agent_type, 'explore');
  const unavailable = structuredClone(capabilities);
  unavailable.agents[1].tools = [];
  assert.equal(nextBatch(unavailable, { tasks: [fresh] }).assignments[0].agent_type, undefined);
  const thread = makeJob('retained', {
    kind: 'thread', dispatch_tool: 'task', agent: 'worker',
    persona: 'agent-aikido-validator', thread_id: 'existing'
  });
  assert.equal(nextBatch(capabilities, { tasks: [thread] }).assignments[0].agent_type, undefined);
});

test('Cowork parallelism never exceeds the host limit', () => {
  const config = structuredClone(policy);
  config.limits.max_parallel_tasks = 10;
  const capabilities = { ...multiagent(), host: 'cowork' };
  const tasks = Array.from({ length: 5 }, (_, i) => job(`job-${i}`));
  assert.equal(nextBatch(capabilities, { tasks }, config).launch.length, 4);
});

test('dispatch uses actual context Tool IDs, not a required new_task name', () => {
  const result = batch([job('a'), job('b')]);
  assert.deepEqual(result.launch, ['a', 'b']);
  assert.equal(result.mode, 'parallel');
  assert.equal(batch([job('a', { dispatch_tool: 'new_task' })]).blocked[0].reason,
    'unavailable_dispatch_tool');
});
test('MCP availability is worker-specific, not inherited from parent', () => {
  const capabilities = multiagent();
  capabilities.agents[0].tools = [];
  assert.equal(batch([job('a')], capabilities).blocked[0].reason, 'unavailable_or_unauthorized_tool');
  capabilities.agents[0].tools_complete = false;
  assert.equal(batch([job('a')], capabilities).blocked[0].reason, 'unknown_worker_tools');
});
test('authorized worker-only MCP Tool can be used without parent access', () => {
  const capabilities = multiagent();
  capabilities.tools = capabilities.tools.filter(tool => tool.scope === 'delegation');
  assert.deepEqual(batch([job('a')], capabilities).launch, ['a']);
});
test('direct calls need no delegation Tool, but require authorized context Tools', () => {
  const capabilities = multiagent();
  capabilities.tools = capabilities.tools.filter(tool => tool.scope !== 'delegation');
  const direct = job('direct', { agent: null });
  assert.deepEqual(batch([direct], capabilities).launch, ['direct']);
  capabilities.tools[0].authorized = false;
  assert.equal(batch([direct], capabilities).status, 'blocked');
});
test('unavailable/self workers and unauthorized delegation cannot launch', () => {
  assert.equal(batch([job('a', { agent: 'missing' })]).status, 'blocked');
  assert.equal(batch([job('a', { agent: policy.activation.self })]).status, 'blocked');
  const capabilities = multiagent();
  capabilities.tools[0].authorized = false;
  assert.equal(batch([job('a')], capabilities).status, 'blocked');
});
test('dependencies sequence and join only after verified completion', () => {
  const jobs = [job('a'), job('b'), job('join', { depends_on: ['a', 'b'] })];
  assert.deepEqual(batch(jobs).launch, ['a', 'b']);
  assert.deepEqual(batch(jobs).waiting, [{ id: 'join', reason: 'dependencies_pending' }]);
  jobs[0].state = 'ok';
  jobs[0].acceptance_verified = true;
  jobs[1].state = 'ok';
  assert.equal(batch(jobs).blocked.find(item => item.id === 'join').reason, 'prerequisite_not_accepted');
  jobs[1].acceptance_verified = true;
  assert.deepEqual(batch(jobs).launch, ['join']);
  jobs[2].state = 'ok';
  jobs[2].acceptance_verified = true;
  assert.equal(batch(jobs).status, 'complete');
});
test('failed/partial prerequisites block dependents while independent branches proceed', () => {
  for (const state of ['error', 'partial', 'blocked']) {
    const result = batch([job('a', { state }), job('dependent', { depends_on: ['a'] }), job('b')]);
    assert.deepEqual(result.launch, ['b']);
    assert.equal(result.blocked.find(item => item.id === 'dependent').reason, 'prerequisite_not_accepted');
  }
});
test('missing upstream capabilities block descendants regardless of task listing order', () => {
  const result = batch([
    job('last', { depends_on: ['middle'] }),
    job('middle', { depends_on: ['first'] }),
    job('first', { tools: ['not-in-context'] })
  ]);
  assert.equal(result.status, 'blocked');
  assert.deepEqual(result.launch, []);
  assert.deepEqual(result.waiting, []);
  assert.deepEqual(result.blocked, [
    { id: 'first', reason: 'unavailable_or_unauthorized_tool' },
    { id: 'middle', reason: 'prerequisite_not_accepted' },
    { id: 'last', reason: 'prerequisite_not_accepted' }
  ]);
});
test('read/read overlap is safe but file and MCP writes are serialized', () => {
  const resources = { read: ['mcp/repo'], write: [] };
  assert.equal(batch([job('a', { resources }), job('b', { resources })]).mode, 'parallel');
  const write = job('a', { resources: { read: [], write: ['mcp/repo/'] } });
  const read = job('b', { resources: { read: ['mcp/repo/object'], write: [] } });
  assert.equal(batch([write, read]).waiting[0].reason, 'resource_conflict');
  assert.equal(batch([read, write]).waiting[0].reason, 'resource_conflict');
  assert.equal(batch([write, job('b', { resources: write.resources })]).mode, 'sequential');
  assert.equal(batch([job('a', { resources: { read: [], write: ['*'] } }), read]).mode, 'sequential');
});
test('running tasks retain locks and consume the concurrency limit', () => {
  const running = job('a', { state: 'running', resources: { read: [], write: ['repo'] } });
  assert.equal(batch([running, job('b')]).waiting[0].reason, 'resource_conflict');
  const result = batch([job('a', { state: 'running' }), job('b'), job('c'), job('d')]);
  assert.deepEqual(result.launch, ['b', 'c']);
  assert.deepEqual(result.running, ['a']);
  assert.equal(result.waiting[0].reason, 'concurrency_limit');
});
test('tasks that use only checked tools may share files; a shell, an exclusive scope and a thread still hold them', () => {
  const agents = [{ id: 'worker', scope: 'specialist', tools_complete: true, tools: ['read', 'write', 'shell'].map(id => ({ id, authorized: true })) }];
  const capabilities = { ...multiagent(), agents, checked_tools: ['read', 'write'] };
  const writer = (id, patch = {}) => job(id, { tools: ['read', 'write'], resources: { read: [], write: ['repo/a'] }, ...patch });
  assert.deepEqual(batch([writer('a'), writer('b')], capabilities).launch, ['a', 'b']);
  assert.deepEqual(batch([writer('a', { state: 'running' }), writer('b')], capabilities).launch, ['b']);
  const { checked_tools, ...undeclared } = capabilities;
  for (const [jobs, host] of [
    [[writer('a'), writer('b')], undeclared],
    [[writer('a'), writer('b', { tools: ['write', 'shell'] })], capabilities],
    [[writer('a'), writer('b', { tools: [] })], capabilities],
    [[writer('a'), writer('b', { resources: { read: [], write: ['*'] } })], capabilities],
    [[writer('a', { resources: { read: [], write: ['*'] } }), writer('b')], capabilities],
    [['a', 'b'].map(id => writer(id, { agent: undefined, dispatch_tool: undefined, transport: { kind: 'thread', dispatch_tool: 'context.delegate', agent: 'worker', thread_id: 't1' } })), capabilities],
  ]) assert.equal(batch(jobs, host).waiting[0]?.reason, 'resource_conflict');
  assert.throws(() => batch([writer('a')], { ...capabilities, checked_tools: ['read', 'read'] }), /checked_tools/);
});
test('host without parallel dispatch chooses sequential batches', () => {
  const capabilities = { ...multiagent(), supports_parallel: false };
  const result = batch([job('a'), job('b')], capabilities);
  assert.equal(result.mode, 'sequential');
  assert.deepEqual(result.launch, ['a']);
  assert.equal(batch([job('a', { state: 'running' }), job('b')], capabilities).launch.length, 0);
});
test('invalid DAGs, resources, states and duplicate inventories are explicit errors', () => {
  for (const jobs of [
    [job('a'), job('a')],
    [job('a', { depends_on: ['missing'] })],
    [job('a', { depends_on: ['b'] }), job('b', { depends_on: ['a'] })],
    [job('a', { resources: undefined })],
    [job('a', { resources: { read: ['repo/../a'], write: [] } })],
    [job('a', { state: 'success' })]
  ]) assert.throws(() => batch(jobs));
  const capabilities = multiagent();
  capabilities.tools.push(capabilities.tools[0]);
  assert.throws(() => batch([job('a')], capabilities), /Duplicate/);
  assert.throws(() => batch([job('a')], { ...multiagent(), supports_parallel: undefined }), /verified/);
});
test('evaluate exposes scheduling in every coordination mode', () => {
  const capabilities = { ...multiagent(), plan: { tasks: [job('a')] } };
  assert.deepEqual(evaluate(capabilities).schedule.launch, ['a']);
  assert.equal(evaluate(capabilities).schedule.coordination, 'lead');
  assert.equal(evaluate({ ...capabilities, host: 'kiro' }).schedule.coordination, 'collaborate');
});

const native = (parallel, host = 'roo-code') => ({
  ...multiagent(), host, native_orchestrator: { id: 'native', supports_parallel: parallel }
});
test('collaborate: the native orchestrator receives delegated work; direct tools stay with AI-KIDO', () => {
  const direct = job('d', { agent: null });
  const result = batch([job('a'), direct], native(true));
  assert.equal(result.coordination, 'collaborate');
  assert.deepEqual(result.assignments, [
    { id: 'a', executor: 'native', reason: 'native_delegation' },
    { id: 'd', executor: 'aikido', reason: 'direct_tool' }
  ]);
});
test('takeover: AI-KIDO runs a parallel batch the native orchestrator verifiably cannot', () => {
  const result = batch([job('a'), job('b')], native(false));
  assert.equal(result.mode, 'parallel');
  assert.deepEqual(result.assignments.map(item => [item.executor, item.reason]),
    [['aikido', 'takeover_parallel'], ['aikido', 'takeover_parallel']]);
});
test('no takeover when the native orchestrator parallelizes, or its ability is unknown', () => {
  assert.deepEqual(batch([job('a'), job('b')], native(true)).assignments.map(item => item.executor),
    ['native', 'native']);
  const unknown = batch([job('a'), job('b')], native(null));
  assert.deepEqual(unknown.assignments.map(item => item.reason),
    ['native_parallel_unverified', 'native_parallel_unverified']);
});
test('no takeover when AI-KIDO itself cannot dispatch in parallel', () => {
  const capabilities = { ...native(false), supports_parallel: false };
  const result = batch([job('a'), job('b')], capabilities);
  assert.equal(result.mode, 'sequential');
  assert.deepEqual(result.assignments.map(item => item.executor), ['native']);
});
test('direct mode schedules sequentially with own tools and no verified-parallel claim', () => {
  const capabilities = { ...multiagent(), host: 'unknown', supports_parallel: undefined };
  const result = batch([job('a', { agent: null }), job('b', { agent: null })], capabilities);
  assert.equal(result.coordination, 'direct');
  assert.equal(result.mode, 'sequential');
  assert.deepEqual(result.assignments, [{ id: 'a', executor: 'aikido', reason: 'own_dispatch' }]);
});

const request = () => ({
  version: 2, request_id: 'r1', caller: { agent: 'copilot', return_mode: null },
  coordination: 'lead', objective: 'Verify formats', constraints: ['read-only'],
  tasks: [
    { id: 'agent', depends_on: [], transport: { kind: 'agent', dispatch_tool: 'context.delegate', agent: 'worker' },
      tools: ['mcp.repo/read'], resources: { read: ['docs'], write: [] }, state: 'pending',
      acceptance: ['Report discrepancies'], return: 'task-result/1' },
    { id: 'thread', depends_on: ['agent'], transport: { kind: 'thread', dispatch_tool: 'context.delegate', agent: 'worker', thread_id: null },
      tools: [], resources: { read: [], write: ['docs/out'] }, state: 'pending',
      acceptance: ['Follow-up answered'], return: 'task-result/1' },
    { id: 'mcp', depends_on: [], transport: { kind: 'mcp', server: 'repo', tool: 'mcp.repo/read', arguments: { path: 'a' } },
      tools: ['mcp.repo/read'], resources: { read: ['repo/a'], write: [] }, state: 'pending',
      acceptance: ['File read'], return: 'task-result/1' },
    { id: 'direct', depends_on: [], transport: { kind: 'direct', tool: 'read_file', arguments: { path: 'a' } },
      tools: ['read_file'], resources: { read: ['a'], write: [] }, state: 'pending',
      acceptance: ['Content returned'], return: 'task-result/1' }
  ]
});
const okResult = (patch = {}) => ({
  id: 'agent', status: 'ok', summary: 'Done', artifacts: [], errors: [], next: [], ...patch
});
test('agent, thread, MCP and direct requests share one valid JSON contract', () => {
  assert.deepEqual(validateRequest(request()), { valid: true, errors: [] });
});
test('requests with free-form or ambiguous fields are rejected with precise paths', () => {
  const mutations = [
    r => { r.version = 1; },
    r => { r.coordination = 'inactive'; },
    r => { r.extra = true; },
    r => { delete r.tasks[0].transport; },
    r => { r.tasks[0].transport.kind = 'shell'; },
    r => { r.tasks[0].return = 'text'; },
    r => { r.tasks[0].acceptance = []; },
    r => { r.tasks[2].tools = []; },
    r => { r.tasks[2].transport.arguments = 'a'; },
    r => { delete r.tasks[1].transport.thread_id; },
    r => { r.tasks[1].depends_on = ['missing']; },
    r => { r.tasks[3].id = 'mcp'; },
    r => { r.tasks[0].resources = { read: [] }; }
  ];
  for (const mutate of mutations) {
    const candidate = request();
    mutate(candidate);
    assert.equal(validateRequest(candidate).valid, false, mutate.toString());
  }
  assert.equal(validateRequest('text').valid, false);
});
test('results: statuses are consistent with their errors and never invalid', () => {
  assert.equal(validateResult(okResult()).valid, true);
  assert.equal(validateResult(okResult({ status: 'success' })).valid, false);
  assert.equal(validateResult(okResult({ errors: [{ code: 'E', message: 'x' }] })).valid, false);
  assert.equal(validateResult(okResult({ status: 'error' })).valid, false);
  assert.equal(validateResult(okResult({ status: 'blocked', errors: [{ code: 'tool', message: 'missing' }] })).valid, true);
  assert.equal(validateResult(okResult({ artifacts: [{ type: 'file' }] })).valid, false);
  assert.equal(validateResult(okResult({ extra: 1 })).valid, false);
  assert.equal(validateResult(okResult({ summary: 'x'.repeat(2001) })).valid, false);
});
test('results are bound to a known task and a thread result carries its thread ID', () => {
  const known = request();
  assert.equal(validateResult(okResult({ id: 'missing' }), known).valid, false);
  assert.equal(validateResult(okResult({ id: 'thread' }), known).valid, false);
  assert.equal(validateResult(okResult({ id: 'thread', thread_id: 't-1' }), known).valid, true);
});
test('raw replies are parsed as data, never evaluated', () => {
  assert.equal(parseResult(JSON.stringify(okResult())).valid, true);
  assert.equal(parseResult('Done: all good').valid, false);
  assert.equal(parseResult('{"id":"a"}').valid, false);
});
test('a thread transport is an exclusive lock: no concurrent mutations of one conversation', () => {
  const threaded = id => ({
    id, depends_on: [], tools: [], resources: { read: [], write: [] },
    transport: { kind: 'thread', dispatch_tool: 'context.delegate', agent: 'worker', thread_id: 't-1' }
  });
  const result = nextBatch(multiagent(), { tasks: [threaded('a'), threaded('b')] });
  assert.deepEqual(result.launch, ['a']);
  assert.equal(result.waiting[0].reason, 'resource_conflict');
});
test('transport-based tasks schedule like legacy tasks (agent, MCP and direct)', () => {
  const plan = { tasks: request().tasks.filter(item => item.id !== 'direct' && item.id !== 'thread') };
  const result = nextBatch(multiagent(), plan);
  assert.deepEqual(result.launch, ['agent', 'mcp']);
});
test('evaluate validates a request and its results in one call', () => {
  const result = evaluate({ ...snapshot(), request: request(), results: [okResult()] });
  assert.equal(result.request_validation.valid, true);
  assert.equal(result.result_validation[0].valid, true);
});
test('persona documents never describe an inactive refusal', () => {
  for (const file of ['../../agents/agent-aikido-orchestrator.md', './SKILL.md',
    '../../../../.github/agents/agent-aikido-orchestrator.agent.md',
    '../../../../.claude/agents/agent-aikido-orchestrator.md', '../../../../.roomodes']) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /"status":"inactive"/, file);
    assert.doesNotMatch(text, /Inactive (Native Host|Claude Code) Wrapper/, file);
  }
});
test('Copilot wrapper retains host-enabled default Tools including MCP', () => {
  const wrapper = readFileSync(new URL('../../../../.github/agents/agent-aikido-orchestrator.agent.md',
    import.meta.url), 'utf8');
  const header = wrapper.split('---')[1];
  assert.doesNotMatch(header, /^tools:/m);
  assert.match(header, /disable-model-invocation: true/);
});
