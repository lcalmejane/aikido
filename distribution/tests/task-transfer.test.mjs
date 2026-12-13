import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runHostedTaskCLI } from '../lib/task-store/hosted-cli.mjs';
import { applyBundle, bundleDigest, projectManifest, sendSeed } from '../lib/task-store/task-transfer.mjs';

const roots = [];
const temp = () => { const path = realpathSync(mkdtempSync(join(tmpdir(), 'aikido-transfer-'))); roots.push(path); return path; };
after(() => roots.forEach(path => rmSync(path, { recursive: true, force: true })));
const sha = text => createHash('sha256').update(text).digest('hex');
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, stdio: 'ignore' });

function repo() {
  const root = temp();
  git(root, 'init', '-q', '-b', 'main');
  writeFileSync(join(root, 'a.md'), 'a\n');
  writeFileSync(join(root, '.gitignore'), 'dist/\n');
  git(root, 'add', '-A'); git(root, 'commit', '-qm', 'init');
  return root;
}
const bundle = files => ({ schemaVersion: 'task-result-bundle/1', taskId: 't1', attemptId: 'a1', createdAt: new Date().toISOString(),
  files: files.map(([path, base, next]) => ({ path, baseHash: base === null ? null : sha(base), hash: next === null ? null : sha(next),
    ...(next === null ? {} : { content: Buffer.from(next).toString('base64') }) })) });

test('manifest: tracked, untracked and uncommitted files; ignored files, secrets and Git internals stay out', () => {
  const root = repo();
  writeFileSync(join(root, 'a.md'), 'changed\n');
  writeFileSync(join(root, 'new.tsx'), 'x\n');
  mkdirSync(join(root, 'dist')); writeFileSync(join(root, 'dist/out.js'), 'built\n');
  writeFileSync(join(root, '.env'), 'SECRET=1\n');
  assert.deepEqual(Object.keys(projectManifest(root)), ['.gitignore', 'a.md', 'new.tsx']);
  assert.equal(projectManifest(root)['a.md'], sha('changed\n'));
});

test('result bundle: preview writes nothing, the digest writes all, a local change is a conflict and nothing is written', () => {
  const root = repo();
  const result = bundle([['a.md', 'a\n', 'a2\n'], ['b/new.md', null, 'new\n']]);
  const preview = applyBundle(root, result);
  assert.deepEqual([preview.state, preview.written, preview.applied], ['applied', false, ['a.md', 'b/new.md']]);
  assert.equal(readFileSync(join(root, 'a.md'), 'utf8'), 'a\n');
  assert.throws(() => applyBundle(root, result, { confirm: '0'.repeat(64) }), { code: 'bundle_changed' });
  assert.equal(applyBundle(root, result, { confirm: preview.digest }).written, true);
  assert.equal(readFileSync(join(root, 'b/new.md'), 'utf8'), 'new\n');
  assert.equal(applyBundle(root, result).state, 'unchanged');
  writeFileSync(join(root, 'a.md'), 'mine\n');
  const other = bundle([['a.md', 'a2\n', 'a3\n'], ['c.md', null, 'c\n']]);
  assert.deepEqual(applyBundle(root, other, { confirm: bundleDigest(other) }).conflicts, ['a.md']);
  assert.equal(existsSync(join(root, 'c.md')), false);
  assert.throws(() => applyBundle(root, bundle([['../x', null, 'x']])), { code: 'invalid_path' });
});

test('remote Core Agent: launch sends this workstation state for the task only; result pull previews then writes', async () => {
  const workspace = repo();
  mkdirSync(join(workspace, '.aikido'));
  writeFileSync(join(workspace, 'a.md'), 'uncommitted\n');
  await runHostedTaskCLI(['task', 'config', 'core-agent', 'set', '--url', 'https://core.test', '--project', 'p1', '--token-env', 'REMOTE'], { cwd: workspace, env: { REMOTE: 'tok' } });
  after(() => runHostedTaskCLI(['task', 'config', 'core-agent', 'clear'], { cwd: workspace, env: {} }));
  const calls = [], result = bundle([['a.md', 'uncommitted\n', 'done\n']]);
  const staged = { manifest: {}, files: [] };
  const fetcher = async (url, init) => {
    const path = new URL(String(url)).pathname.replace('/api/workspaces/p1', ''), body = init.body ? JSON.parse(init.body) : undefined;
    calls.push([init.method, path, body]);
    if (path === '/agent/board') return Response.json({ enabled: true, workflows: [], cards: [] });
    if (path === '/agent/sessions') return Response.json(init.method === 'GET' ? [] : { id: 's1' });
    if (path === '/agent/work/seed/parts') {
      Object.assign(staged.manifest, body.manifest ?? {}); staged.files.push(...body.files ?? []);
      return Response.json({ schemaVersion: 'task-seed-part/1', upload: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' });
    }
    if (path === '/agent/work/seed/plan') return Response.json({ needed: Object.keys(staged.manifest).filter(file => file !== '.gitignore'), deleted: ['gone.md'] });
    if (path === '/agent/work/seed') return Response.json({ schemaVersion: 'task-seed/1', seedId: '11111111-2222-3333-4444-555555555555', files: staged.files.length, deleted: 1 });
    if (path.endsWith('/tasks/commands')) return Response.json({ task: { id: 'c1', revision: 1 }, job: { id: 'j1' } });
    if (path === '/agent/work/tasks/c1/result/bundle') return Response.json({ ...result, state: 'kept' });
    return Response.json({ error: 'unexpected' }, { status: 404 });
  };
  const prompt = join(workspace, 'prompt.md'); writeFileSync(prompt, 'Do it');
  const launched = await runHostedTaskCLI(['task', 'launch', '--prompt-file', 'prompt.md'], { cwd: workspace, env: {}, fetcher });
  assert.equal(launched.result.status, 'ok', JSON.stringify(launched.result));
  assert.deepEqual(staged.files.map(file => file.path), ['a.md', 'prompt.md']);
  assert.equal(Buffer.from(staged.files[0].content, 'base64').toString(), 'uncommitted\n');
  assert.deepEqual(calls.find(([, path]) => path === '/agent/work/seed')[2], { upload: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' });
  const schedule = calls.filter(([, path]) => path.endsWith('/tasks/commands')).at(-1)[2];
  assert.equal(schedule.command, 'schedule');
  assert.equal(schedule.input.seed, '11111111-2222-3333-4444-555555555555');

  calls.length = 0;
  await runHostedTaskCLI(['task', 'launch', '--prompt-file', 'prompt.md', '--no-seed'], { cwd: workspace, env: {}, fetcher });
  assert.equal(calls.some(([, path]) => path.startsWith('/agent/work/seed')), false);

  const shown = await runHostedTaskCLI(['task', 'result', 'show', 'c1'], { cwd: workspace, env: {}, fetcher });
  assert.deepEqual(shown.result.files, [{ path: 'a.md', change: 'modified' }]);
  const preview = await runHostedTaskCLI(['task', 'result', 'pull', 'c1'], { cwd: workspace, env: {}, fetcher });
  assert.equal(preview.result.written, false);
  assert.equal(readFileSync(join(workspace, 'a.md'), 'utf8'), 'uncommitted\n');
  const pulled = await runHostedTaskCLI(['task', 'result', 'pull', 'c1', '--digest', preview.result.digest], { cwd: workspace, env: {}, fetcher });
  assert.equal(pulled.result.written, true);
  assert.equal(readFileSync(join(workspace, 'a.md'), 'utf8'), 'done\n');
  assert.equal(calls.some(([method, path]) => method === 'POST' && path.includes('result')), false, 'nothing is sent back to the server');
});

test('starting state in parts: every request under the budget, a large file split on base64 boundaries', async () => {
  const workspace = repo();
  const big = randomBytes(7000);
  writeFileSync(join(workspace, 'big.bin'), big);
  for (let i = 0; i < 40; i++) writeFileSync(join(workspace, `file-${i}-é.md`), `content ${i}\n`);
  const sizes = [], staged = { manifest: {}, files: new Map() };
  const http = async (method, path, body) => {
    sizes.push(Buffer.byteLength(JSON.stringify(body)));
    if (path === '/agent/work/seed/parts') {
      Object.assign(staged.manifest, body.manifest ?? {});
      for (const file of body.files ?? []) staged.files.set(file.path, (file.append ? staged.files.get(file.path) : '') + file.content);
      return { upload: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' };
    }
    if (path === '/agent/work/seed/plan') return { needed: Object.keys(staged.manifest), deleted: [] };
    return { seedId: 's', files: staged.files.size, deleted: 0 };
  };
  await sendSeed(http, workspace, { budget: 2048 });
  assert.ok(sizes.length > 8);
  assert.ok(Math.max(...sizes) <= 2048, `request of ${Math.max(...sizes)} bytes`);
  assert.deepEqual(Buffer.from(staged.files.get('big.bin'), 'base64'), big);
  assert.equal(Buffer.from(staged.files.get('file-7-é.md'), 'base64').toString(), 'content 7\n');
});
