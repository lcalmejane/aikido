// PIL-23 : commandes plan, link, preflight et launch vers le Core Agent ; réponses compactes ; aucun repli silencieux.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { runHostedTaskCLI } from '../lib/task-store/hosted-cli.mjs';

const roots = [];
const temp = (base = tmpdir()) => { const path = realpathSync(mkdtempSync(join(base, 'aikido-pil23-'))); roots.push(path); return path; };
after(() => roots.forEach(path => rmSync(path, { recursive: true, force: true })));
const run = (cwd, ...argv) => runHostedTaskCLI(argv, { cwd, env: {} });

/** Faux Core Agent à état : commandes idempotentes par (session, commandId), plans, liens, préflight. */
async function fakeCore() {
  const series = new Map();
  const calls = [], seen = new Map(), plans = new Map(), cards = [{ id: 'c1', session: 's1', state: 'backlog', title: 'Aval', revision: 2, workflowId: 'automatic', prompt: 'secret' }];
  let next = 1;
  const command = args => {
    const key = `${args.session}/${args.commandId}`;
    if (args.commandId && seen.has(key)) return { ...seen.get(key), duplicate: true };
    let result;
    if (args.command === 'plan-import') {
      const hash = `h${JSON.stringify(args.input.plan).length}`;
      if (args.input.confirm === undefined) return { preview: { hash, id: args.input.plan.id ?? null, tasks: args.input.plan.tasks.length, backlogs: ['default'] } };
      if (plans.has(args.input.plan.id)) throw new Error(`Plan id already exists: ${args.input.plan.id}`);
      plans.set(args.input.plan.id, { id: args.input.plan.id, state: 'draft', tasks: args.input.plan.tasks });
      result = { plan: { id: args.input.plan.id, state: 'draft', revision: 1, hash } };
    } else if (args.command === 'plan-instantiate') {
      const plan = plans.get(args.input.planId);
      if (plan.state !== 'instantiated') { plan.state = 'instantiated'; plan.ids = plan.tasks.map(item => { const id = `t${next++}`; cards.push({ id, session: args.session, title: item.title, state: 'backlog', revision: 1, prompt: 'p' }); return id; }); }
      result = { plan: { id: plan.id, state: plan.state }, tasks: plan.ids.map(id => ({ ...cards.find(card => card.id === id), summary: 'long', complexity: { level: 'low', reasons: ['x'] } })) };
    } else if (args.command === 'link') {
      const card = cards.find(item => item.id === args.taskId);
      card.revision += 1; card.predecessors = { join: args.input.join ?? 'all', items: [{ taskId: args.input.taskId, until: args.input.until ?? 'finished' }] };
      result = { task: { ...card, complexity: { level: 'low' } } };
    } else if (args.command === 'create') {
      const id = `t${next++}`; cards.push({ id, session: args.session, title: args.input.title, state: 'ready', revision: 1 }); result = { task: cards.at(-1) };
    } else if (args.command === 'schedule') {
      const card = cards.find(item => item.id === args.taskId); card.revision += 1; result = { task: card, job: { id: `j-${card.id}` } };
    } else result = { task: { id: args.taskId } };
    if (args.commandId) seen.set(key, result);
    return result;
  };
  const answers = {
    workflows_list: () => ({ workflows: [] }), sessions_list: () => [{ id: 's-cli', title: 'AI-KIDO CLI' }], session_create: () => ({ id: 's-cli' }),
    cards_list: () => ({ enabled: true, cards }), card_command: command,
    series_list: () => ({ schemaVersion: 'task-series/1', series: [...series.values()] }),
    series_save: args => { const item = { id: args.series.id, state: 'active', series: args.series, nextAt: '2026-12-08T08:00:00.000Z', runs: 0, spentTokens: 0, reason: null,
      sentence: { fr: { rhythm: 'Chaque jour', overlap: 'sauter' }, en: { rhythm: 'Every day', overlap: 'skip' } }, occurrences: [] };
      series.set(item.id, item); return { series: args.series, nextAt: item.nextAt }; },
    series_action: args => { const item = series.get(args.id); if (args.action === 'delete') { series.delete(args.id); return { id: args.id, deleted: true }; }
      item.state = args.action === 'pause' ? 'paused' : 'active'; return item; },
    cards_bulk: args => {
      const digest = 'd'.repeat(64);
      const items = (args.taskIds ?? ['t-a', 't-b']).map(taskId => ({ taskId, command: args.action }));
      if (args.confirm && args.confirm !== digest) throw new Error('La sélection a changé depuis l\'aperçu : refaire l\'aperçu.');
      return { schemaVersion: 'task-bulk/1', action: args.action, digest, total: items.length, planned: items.length, refused: 0, missing: [],
        preview: !args.confirm, items, ...(args.confirm ? { done: items.length, failed: [] } : {}) };
    },
    capability_preflight: args => ({ schemaVersion: 'capability-preflight/1', verdict: 'ready-with-relay', sha256: 'abc',
      items: args.needs.map(need => ({ kind: need.kind, id: need.id, status: 'ready', detail: 'x'.repeat(500), candidates: [] })), equivalences: [{ big: 'y'.repeat(2000) }] }),
  };
  const tools = ['workflows_list', 'workflow_save', 'workflow_delete', 'cards_list', 'card_command', 'sessions_list', 'session_create', 'capability_preflight',
    'series_list', 'series_save', 'series_action', 'cards_bulk'];
  const server = createServer((request, response) => {
    let text = ''; request.on('data', chunk => { text += chunk; });
    request.on('end', () => {
      const { id, method, params } = JSON.parse(text);
      let result;
      try {
        if (method === 'tools/call') calls.push({ name: params.name, args: params.arguments });
        result = method === 'tools/list' ? { tools: tools.map(name => ({ name })) }
          : method === 'tools/call' ? { content: [{ type: 'text', text: JSON.stringify(answers[params.name](params.arguments)) }] } : {};
      } catch (error) { result = { isError: true, content: [{ type: 'text', text: error.message }] }; }
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify({ jsonrpc: '2.0', id, result }));
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  after(() => server.close());
  return { calls, cards, plans, url: `http://127.0.0.1:${server.address().port}/mcp` };
}
function link(workspace, url, runtime = join(temp(), 'runtime.json')) {
  writeFileSync(runtime, JSON.stringify({ url, headers: { authorization: 'Bearer local' } }));
  chmodSync(runtime, 0o600);
  writeFileSync(join(workspace, '.mcp.json'), JSON.stringify({ mcpServers: { 'tatami-core-agent': { command: 'x', args: ['--runtime', runtime, '--header', 'x-tatami-project=p1'] } } }));
  return runtime;
}
const plan = { title: 'Lot', tasks: [{ key: 'a', title: 'Cadrer' }, { key: 'b', title: 'Réaliser', dependsOn: ['a'] }] };

test('c1 : un plan AI-KIDO envoyé deux fois au Core Agent ne crée ni plan ni cartes en double', async () => {
  const core = await fakeCore();
  const workspace = temp(); mkdirSync(join(workspace, '.aikido')); link(workspace, core.url);
  writeFileSync(join(workspace, 'plan.json'), JSON.stringify(plan));
  const preview = await run(workspace, 'task', 'plan', 'send', '--file', 'plan.json');
  assert.equal(preview.exitCode, 0, JSON.stringify(preview.result));
  assert.equal(preview.result.route, 'core-agent');
  assert.equal(preview.result.preview.tasks, 2);
  assert.equal(core.plans.size, 0, 'aperçu sans écriture');
  const first = await run(workspace, 'task', 'plan', 'send', '--file', 'plan.json', '--confirm');
  assert.equal(first.exitCode, 0, JSON.stringify(first.result));
  assert.equal(first.result.tasks.length, 2);
  const again = await run(workspace, 'task', 'plan', 'send', '--file', 'plan.json', '--confirm');
  assert.equal(again.exitCode, 0, JSON.stringify(again.result));
  assert.equal(again.result.duplicate, true);
  assert.deepEqual(again.result.tasks.map(item => item.id), first.result.tasks.map(item => item.id));
  assert.equal(core.plans.size, 1);
  assert.equal(core.cards.filter(card => ['Cadrer', 'Réaliser'].includes(card.title)).length, 2);
});

test('c2 : réponses compactes (plan, link, preflight, launch)', async () => {
  const core = await fakeCore();
  const workspace = temp(); link(workspace, core.url);
  writeFileSync(join(workspace, 'plan.json'), JSON.stringify(plan));
  const sent = await run(workspace, 'task', 'plan', 'send', '--file', 'plan.json', '--confirm');
  for (const task of sent.result.tasks) { assert.equal(task.prompt, undefined); assert.equal(task.complexity, undefined); }
  const linked = await run(workspace, 'task', 'link', 'c1', '--after', sent.result.tasks[0].id, '--until', 'accepted');
  assert.equal(linked.exitCode, 0, JSON.stringify(linked.result));
  assert.equal(linked.result.task.prompt, undefined);
  assert.deepEqual(linked.result.task.predecessors.items.map(item => item.taskId), [sent.result.tasks[0].id]);
  writeFileSync(join(workspace, 'needs.json'), JSON.stringify({ needs: [{ kind: 'skill', id: 'analyse', need: 'résumer' }] }));
  const preflight = await run(workspace, 'task', 'preflight', '--file', 'needs.json');
  assert.equal(preflight.exitCode, 0, JSON.stringify(preflight.result));
  assert.deepEqual(preflight.result.preflight, { verdict: 'ready-with-relay', sha256: 'abc', items: [{ kind: 'skill', id: 'analyse', status: 'ready' }] });
  assert.ok(JSON.stringify(preflight.result).length < 400);
  writeFileSync(join(workspace, 'prompt.md'), 'Écrire la doc');
  const launched = await run(workspace, 'task', 'launch', '--prompt-file', 'prompt.md', '--command-id', 'demo-1');
  const relaunched = await run(workspace, 'task', 'launch', '--prompt-file', 'prompt.md', '--command-id', 'demo-1');
  assert.equal(launched.exitCode, 0, JSON.stringify(launched.result));
  assert.equal(relaunched.result.task.id, launched.result.task.id, 'relance du même lancement sans doublon');
  assert.equal(launched.result.task.prompt, undefined);
});

test('c3 : aucun repli silencieux ; le mode local est explicite', async () => {
  // Core Agent configuré (extension) mais arrêté : refus explicite, sauf --local.
  const workspace = temp(); mkdirSync(join(workspace, '.aikido'));
  link(workspace, 'http://127.0.0.1:9/mcp');
  const refused = await run(workspace, 'task', 'list');
  assert.equal(refused.exitCode, 1);
  assert.equal(refused.result.code, 'host_unavailable');
  assert.match(refused.result.message, /--local/);
  const local = await run(workspace, 'task', 'list', '--local');
  assert.equal(local.exitCode, 0, JSON.stringify(local.result));
  assert.equal(local.result.route, 'local');
  // Sans Core Agent configuré : local, et la réponse le dit.
  const alone = temp();
  const plain = await run(alone, 'task', 'list');
  assert.equal(plain.result.route, 'local');
  assert.match(plain.result.coreAgent, /no tatami-core-agent entry/);
  // Les commandes qui n'ont de sens que sur le Core Agent ne retombent jamais en local.
  writeFileSync(join(alone, 'plan.json'), JSON.stringify(plan));
  for (const argv of [['task', 'plan', 'send', '--file', 'plan.json'], ['task', 'preflight', '--file', 'plan.json'], ['task', 'link', 'x', '--after', 'y']]) {
    const outcome = await run(alone, ...argv);
    assert.equal(outcome.result.code, 'host_unavailable', argv.join(' '));
  }
});

test('PIL-26 : séries sur le Core Agent (list, save, pause, resume, run, delete) ; jamais en local', async () => {
  const core = await fakeCore();
  const workspace = temp(); link(workspace, core.url);
  writeFileSync(join(workspace, 'series.json'), JSON.stringify({ id: 'nuit', title: 'Tests de nuit', workflowId: 'analysis', missed: 'ask',
    when: { kind: 'repeat', every: { unit: 'days', n: 1 }, time: '02:00', timezone: 'Europe/Paris', end: { budget: 50000 } } }));
  const saved = await run(workspace, 'task', 'series', 'save', '--file', 'series.json');
  assert.equal(saved.exitCode, 0, JSON.stringify(saved.result));
  assert.equal(core.calls.find(call => call.name === 'series_save').args.session, 's-cli', 'série rangée dans la conversation du CLI');
  const listed = await run(workspace, 'task', 'series', 'list');
  assert.deepEqual(listed.result.series, [{ id: 'nuit', state: 'active', title: 'Tests de nuit', rhythm: 'Every day', nextAt: '2026-12-08T08:00:00.000Z', runs: 0, spentTokens: 0, reason: null, occurrences: [] }]);
  assert.equal((await run(workspace, 'task', 'series', 'pause', 'nuit')).result.series.state, 'paused');
  assert.equal((await run(workspace, 'task', 'series', 'resume', 'nuit')).result.series.state, 'active');
  assert.equal((await run(workspace, 'task', 'series', 'delete', 'nuit')).result.code, 'confirmation_required');
  assert.equal((await run(workspace, 'task', 'series', 'delete', 'nuit', '--confirm')).exitCode, 0);
  assert.equal((await run(workspace, 'task', 'series', 'explode', 'nuit')).exitCode, 2);
  const local = await run(temp(), 'task', 'series', 'list', '--local');
  assert.equal(local.result.code, 'host_unavailable', 'aucune série locale implicite');
});

test('task bulk : aperçu, puis exécution sur empreinte ; filtre ou identifiants, usage vérifié', async () => {
  const core = await fakeCore();
  const workspace = temp(); link(workspace, core.url);
  const preview = await run(workspace, 'task', 'bulk', 'archive', '--state', 'done,cancelled', '--workflow', 'dev');
  assert.equal(preview.exitCode, 0, JSON.stringify(preview.result));
  assert.equal(preview.result.preview, true);
  const sent = core.calls.filter(call => call.name === 'cards_bulk').at(-1).args;
  assert.deepEqual(sent, { action: 'archive', filter: { state: ['done', 'cancelled'], workflowId: 'dev' } });
  assert.match(preview.result.next, /--confirm d{64}$/);
  const done = await run(workspace, 'task', 'bulk', 'priority', '--ids', 't-a,t-b', '--value', '3', '--confirm', 'd'.repeat(64));
  assert.equal(done.exitCode, 0, JSON.stringify(done.result));
  assert.deepEqual(core.calls.filter(call => call.name === 'cards_bulk').at(-1).args, { action: 'priority', taskIds: ['t-a', 't-b'], value: 3, confirm: 'd'.repeat(64) });
  assert.equal(done.result.done, 2);
  for (const bad of [['bulk', 'explode', '--ids', 'x'], ['bulk', 'archive'], ['bulk', 'priority', '--ids', 'x'], ['bulk', 'archive', '--ids', 'x', '--confirm', 'oops']]) {
    const refused = await run(workspace, 'task', ...bad);
    assert.notEqual(refused.exitCode, 0, bad.join(' '));
  }
});
