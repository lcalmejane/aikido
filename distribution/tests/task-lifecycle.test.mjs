// Local life of a card, and a store shared by several command processes.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openTaskStore } from '../lib/task-store/index.mjs';
import { runTaskCLI } from '../lib/task-store/cli.mjs';
import { runHostedTaskCLI } from '../lib/task-store/hosted-cli.mjs';

const TASK = resolve(fileURLToPath(new URL('../../.aikido/hard_points/system/task-store/task.mjs', import.meta.url)));
const root = realpathSync(mkdtempSync(join(tmpdir(), 'aikido-lifecycle-')));
after(() => rmSync(root, { recursive: true, force: true }));

function harness(name) {
  const workspace = join(root, name, 'ws'), storeRoot = join(root, name, 'store');
  mkdirSync(join(workspace, '.aikido'), { recursive: true });
  const file = value => { const path = join(root, name, `${Math.random().toString(36).slice(2)}.json`); writeFileSync(path, JSON.stringify(value)); return path; };
  const run = (...args) => runTaskCLI(['task', ...args, '--workspace', workspace, '--store', storeRoot], { cwd: workspace }).result;
  const open = (options = {}) => openTaskStore({ workspacePath: workspace, storeRoot, actor: { type: 'human', id: userInfo().username }, ...options });
  return { workspace, storeRoot, file, run, open, create: card => run('create', '--file', file(card)).task };
}

test('cards go from next to done without a person, one command per step', () => {
  const { file, run, create } = harness('auto');
  create({ id: 'a', title: 'A', prompt: 'a.1 : done', acceptanceCriteria: ['a.1'], touches: ['src/a'] });
  create({ id: 'b', title: 'B', touches: ['src/a/x.mjs'] });
  create({ id: 'c', title: 'C', touches: ['src/c'], workflowId: 'implementation' });
  create({ id: 'd', title: 'D', predecessors: { items: [{ taskId: 'a' }] }, touches: ['doc'] });
  create({ id: 'e', title: 'E' });
  const ids = list => (list ?? []).map(card => card.id);
  const next = run('next');
  assert.deepEqual([ids(next.together), ids(next.after), ids(next.unknown), next.blocked[0].by], [['a', 'c'], ['b'], ['e'], ['a']]);
  assert.deepEqual(next.after[0].waitsFor, ['a']);
  const checked = run('next', '--checked-writes');
  assert.deepEqual([ids(checked.together), checked.after, checked.unknown, checked.blocked[0].by], [['a', 'b', 'c', 'e'], undefined, undefined, ['a']]);
  assert.deepEqual(run('start', 'a').brief, { id: 'a', title: 'A', prompt: 'a.1 : done', acceptanceCriteria: ['a.1'], touches: ['src/a'], review: 'automated' });
  assert.deepEqual(run('next').after, [{ id: 'b', title: 'B', waitsFor: ['a'] }], 'a card sharing files with a running one waits');
  assert.deepEqual(ids(run('next', '--checked-writes').together), ['b', 'c', 'e']);
  assert.equal(run('start', 'd').code, 'dependency_blocked');
  assert.equal(run('finish', 'a', '--score', '9', '--reason', 'x').code, 'not_delivered');
  assert.deepEqual(run('deliver', 'a', '--summary', 'A works').missing, ['a.1']);
  assert.equal(run('deliver', 'a', '--file', file({ proofs: { 'z.9': 'no' } })).code, 'validation');
  assert.equal(run('deliver', 'a', '--file', file({ proofs: { 'a.1': 'test green' } })).state, 'review');
  assert.equal(run('finish', 'a').code, 'usage', 'a review without a score closes nothing');
  assert.deepEqual([run('finish', 'a', '--score', '5', '--reason', 'one case missing').accepted, ids(run('next').rejected)], [false, ['a']]);
  assert.match(run('start', 'a').brief.rejected, /5\/10: one case missing/);
  run('deliver', 'a');
  const done = run('finish', 'a', '--score', '8', '--reason', 'criterion proved');
  assert.deepEqual([done.state, ids(done.launchable).includes('d')], ['done', true]);
  assert.deepEqual(run('brief', 'd').brief.results, [{ id: 'a', title: 'A', summary: 'A works' }]);
  run('start', 'c'); run('deliver', 'c');
  assert.equal(run('finish', 'c', '--score', '7', '--reason', 'ok').state, 'done');
});

test('a card stored with the former dependsOn field waits for the cards it names', () => {
  const { storeRoot, run, open, create } = harness('former');
  create({ id: 'a', title: 'A' });
  create({ id: 'b', title: 'B' });
  create({ id: 'c', title: 'C', predecessors: { items: [{ taskId: 'a' }, { taskId: 'b' }] } });
  create({ id: 'd', title: 'D', touches: ['src/d'], predecessors: { items: [{ taskId: 'a' }] } });
  const journal = readdirSync(storeRoot, { recursive: true }).map(path => join(storeRoot, path)).find(path => path.endsWith('.jsonl'));
  const former = event => {
    if (event.data.task?.predecessors?.items.length) {
      event.data.task.dependsOn = event.data.task.predecessors.items.map(item => item.taskId);
      delete event.data.task.predecessors;
    }
    return JSON.stringify(event);
  };
  writeFileSync(journal, `${readFileSync(journal, 'utf8').trim().split('\n').map(line => former(JSON.parse(line))).join('\n')}\n`);
  run('start', 'a'); run('start', 'b');
  const next = run('next');
  assert.deepEqual([next.together, next.after, next.unknown], [undefined, undefined, undefined]);
  assert.deepEqual(next.blocked.map(({ id, by }) => [id, by]).sort(), [['c', ['a', 'b']], ['d', ['a']]]);
  assert.equal(run('start', 'c').code, 'dependency_blocked');
  for (const id of ['a', 'b']) { run('deliver', id); run('finish', id, '--score', '8', '--reason', 'ok'); }
  assert.deepEqual([run('next').unknown.map(card => card.id), run('next').together.map(card => card.id)], [['c'], ['d']]);
  // A link removed since then stays removed.
  const store = open();
  store.unlinkPredecessor('c', 'a', { expectedRevision: store.getTask('c').revision });
  store.close();
  assert.deepEqual(run('show', 'c').task.predecessors.items.map(item => item.taskId), ['b']);
});

test('a card reviewed by a person is never closed by a score, and does not hold the others', () => {
  const { run, create } = harness('human');
  create({ id: 'h', title: 'H', labels: ['review:human'], touches: ['a'] });
  create({ id: 'w', title: 'W', workflowId: 'implementation-with-approval', labels: ['review:automated'], touches: ['b'] });
  create({ id: 'x', title: 'X', touches: ['c'] });
  for (const id of ['h', 'w']) {
    run('start', id);
    assert.equal(run('deliver', id).review, 'human');
    assert.equal(run('finish', id, '--score', '10', '--reason', 'ok').code, 'human_review');
  }
  const next = run('next');
  assert.deepEqual([next.waitingForPerson.map(card => card.id), next.together.map(card => card.id)], [['h', 'w'], ['x']]);
  assert.equal(run('finish', 'w', '--person-said', 'I accept').state, 'done');
});

test('rejections are bounded, and a workflow saved on the fly is used at once', async () => {
  const { workspace, storeRoot, file, run, create } = harness('fly');
  const saved = await runHostedTaskCLI(['workflow', 'save', '--local', '--workspace', workspace, '--store', storeRoot, '--file',
    file({ label: 'Quick page', steps: [{ label: 'Do', type: 'dispatch' }, { label: 'Check', type: 'verify' }] })], { cwd: workspace, env: {} });
  assert.equal(saved.exitCode, 0, JSON.stringify(saved.result));
  assert.equal(create({ id: 'q', title: 'Q', workflowId: 'quick-page', retryPolicy: { maxAttempts: 2 } }).workflowId, 'quick-page');
  for (let turn = 0; turn < 2; turn += 1) {
    assert.equal(run('start', 'q').state, 'running');
    run('deliver', 'q');
    assert.equal(run('finish', 'q', '--score', '2', '--reason', 'no').accepted, false);
  }
  assert.equal(run('start', 'q').code, 'retries_exhausted');
});

test('ten processes read and write the same store: no error, nothing lost', { timeout: 120_000 }, async () => {
  const { workspace, storeRoot, file, open } = harness('crowd');
  const command = (...args) => new Promise(done => execFile(process.execPath, [TASK, 'task', ...args, '--local', '--workspace', workspace, '--store', storeRoot],
    { cwd: workspace }, (error, stdout) => done({ failed: !!error, ...JSON.parse(stdout || '{}') })));
  const agent = async name => {
    const out = [];
    out.push(await command('create', '--file', file({ id: name, title: name, acceptanceCriteria: ['k.1'], touches: [name] })));
    out.push(await command('list'), await command('start', name), await command('show', name));
    out.push(await command('deliver', name, '--file', file({ summary: `by ${name}`, proofs: { 'k.1': name } })), await command('next'));
    out.push(await command('finish', name, '--score', '9', '--reason', name));
    return out;
  };
  const names = Array.from({ length: 10 }, (_, index) => `agent-${index}`);
  const results = (await Promise.all(names.map(agent))).flat();
  assert.deepEqual(results.filter(result => result.failed || result.status !== 'ok'), []);
  const store = open();
  assert.deepEqual(names.map(name => [store.getTask(name).state, store.getTask(name).summary, store.getTask(name).verifications['k.1'].evidence]),
    names.map(name => ['done', `by ${name}`, name]));
  store.close();
  assert.deepEqual(readdirSync(storeRoot).filter(name => name.startsWith('writer.lock')), []);
});

test('an abandoned lock is taken over by one process, a live one is waited for then named', { timeout: 60_000 }, async () => {
  const { workspace, storeRoot, run, create, open } = harness('lock');
  create({ id: 'a', title: 'A' });
  const lock = join(storeRoot, 'writer.lock');
  const { pid } = spawnSync(process.execPath, ['-e', '']);
  writeFileSync(lock, JSON.stringify({ pid, token: 'dead', openedAt: new Date().toISOString() }));
  // A process died while it was removing that lock.
  const { createHash } = await import('node:crypto');
  writeFileSync(`${lock}.${createHash('sha256').update(readFileSync(lock)).digest('hex').slice(0, 16)}.takeover.0`, String(pid));
  const updates = await Promise.all(Array.from({ length: 8 }, (_, index) => new Promise(done => execFile(process.execPath,
    [TASK, 'task', 'create', '--local', '--file', harness(`card-${index}`).file({ id: `n-${index}`, title: 'N' }), '--workspace', workspace, '--store', storeRoot],
    { cwd: workspace }, (error, stdout) => done(JSON.parse(stdout).status)))));
  assert.deepEqual([updates, run('list').tasks.length, existsSync(lock)], [Array(8).fill('ok'), 9, false]);

  const holder = open();
  assert.equal(run('show', 'a').task.id, 'a', 'reading does not wait for the writer');
  assert.throws(() => open({ readOnly: true }).createTask({ title: 'no' }), { code: 'read_only' });
  assert.throws(() => open({ lockWaitMs: 150 }), error => error.code === 'writer_locked' && error.details.pid === process.pid && /stop it/.test(error.message));
  holder.close();

  const writer = spawn(process.execPath, ['--input-type=module', '-e', `import { openTaskStore } from ${JSON.stringify(new URL('../lib/task-store/index.mjs', import.meta.url).href)};
    const store = openTaskStore({ workspacePath: ${JSON.stringify(workspace)}, storeRoot: ${JSON.stringify(storeRoot)}, actor: { id: 'bob', type: 'human' } });
    console.log('held'); setTimeout(() => store.close(), 600);`]);
  await new Promise(done => writer.stdout.once('data', done));
  open({ lockWaitMs: 20_000 }).close();
  // A lock that cannot be read is an error of its own, not an unknown card.
  writeFileSync(join(storeRoot, 'store.json'), '{');
  const broken = await runHostedTaskCLI(['task', 'transition', 'a', '--to', 'ready', '--local', '--workspace', workspace, '--store', storeRoot], { cwd: workspace, env: {} });
  assert.equal(broken.result.code, 'corrupt_store');
});
