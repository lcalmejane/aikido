import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { planExport, run } from '../../.aikido/hard_points/system/aikido-atx/aikido-atx.mjs';
import { readWorkflowMarkdown, simulateWorkflow, validateWorkflow } from '../../.aikido/hard_points/system/task-store/workflow.mjs';

const posixOnly = { skip: process.platform === 'win32' ? 'POSIX executable bits' : false };
const sandbox = realpathSync(mkdtempSync(join(tmpdir(), 'aikido-atx-')));
after(() => rmSync(sandbox, { recursive: true, force: true }));
const bin = join(sandbox, 'bin');
mkdirSync(bin);
const env = { ...process.env, PATH: bin + delimiter + process.env.PATH };
const fakeAtx = (write = null) => {
  writeFileSync(join(bin, "atx"), `#!/usr/bin/env node\nconst fs = require("node:fs");\nfs.appendFileSync(${JSON.stringify(join(sandbox, "calls"))}, process.argv.slice(2).join(" ") + "\\n");\n${write ? `fs.writeFileSync(${JSON.stringify(write)}, "b");` : ""}\n`);
  chmodSync(join(bin, "atx"), 0o755);
};
const calls = () => (existsSync(join(sandbox, 'calls')) ? readFileSync(join(sandbox, 'calls'), 'utf8') : '');
let count = 0;
function repository(branch = 'feat/atx') {
  const root = join(sandbox, 'repo-' + (count += 1));
  mkdirSync(root);
  const git = (...args) => assert.equal(spawnSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t.test', ...args]).status, 0, args.join(' '));
  git('init', '-q', '-b', branch);
  writeFileSync(join(root, 'a.txt'), 'a\n');
  git('add', '.');
  git('commit', '-qm', 'init');
  return root;
}
const execArgs = (repo, ...more) => ['exec', '--name', 'my-td', '--repo', repo, '--limit', '30', ...more];
const go = (argv) => run([...argv, '--confirm', run(argv, { env }).planId], { env, stdio: 'ignore' });

test('a plan runs nothing, has safe defaults, and only its own ID starts atx', posixOnly, () => {
  fakeAtx();
  const repo = repository();
  const plan = run(execArgs(repo), { env });
  assert.equal(plan.status, 'plan');
  assert.deepEqual(plan.argv, ['custom', 'def', 'exec', '-n', 'my-td', '-p', repo, '--limit', '30', '-d']);
  assert.equal(calls(), '');
  assert.throws(() => run([...execArgs(repo), '--confirm', 'x'], { env }), /plan changed/);
  assert.ok(run(execArgs(repo, '--autonomous'), { env }).argv.includes('-t'));
  assert.throws(() => run(['exec', '--name', 'my-td', '--repo', repo], { env }), /--limit/);
  assert.throws(() => run(['exec', '--name', '-t', '--repo', repo, '--limit', '3'], { env }), /--name/);
  assert.throws(() => run(execArgs(repository('main')), { env }), /dedicated branch/);
  writeFileSync(join(repo, 'dirty'), 'x');
  assert.throws(() => run(execArgs(repo), { env }), /clean/);
});

test('an exit code of 0 is never enough: changes and an independent check are required', posixOnly, () => {
  fakeAtx();
  assert.equal(go(execArgs(repository())).status, 'failed', 'nothing changed');
  const change = (repo) => fakeAtx(join(repo, 'b.txt'));
  let repo = repository(); change(repo);
  assert.equal(go(execArgs(repo)).status, 'unverified');
  repo = repository(); change(repo);
  assert.equal(go(execArgs(repo, '--verify', '["node","-e","process.exit(1)"]')).status, 'failed');
  repo = repository(); change(repo);
  const done = go(execArgs(repo, '--verify', '["node","-e","process.exit(0)"]'));
  assert.deepEqual([done.status, done.changed, done.verified], ['ok', true, true]);
});

test('export writes a portable definition, draft and publish are separate confirmed plans', posixOnly, () => {
  const root = join(sandbox, 'project');
  const skill = join(root, '.aikido/hard_points/system/demo');
  mkdirSync(join(skill, 'references'), { recursive: true });
  mkdirSync(join(root, '.aikido/spec'), { recursive: true });
  writeFileSync(join(root, '.aikido/spec/private.md'), '---\ndescription: x\n---\n');
  writeFileSync(join(skill, 'SKILL.md'), '---\nname: demo\ndescription: "Use for a demo: yes."\ndisable-model-invocation: true\n---\n# Demo\n[a](references/a.md) [g](guide.md#x) [out](../../other.md)\n');
  writeFileSync(join(skill, 'references/a.md'), '[back](../SKILL.md)\n');
  writeFileSync(join(skill, 'guide.md'), 'Guide\n');
  writeFileSync(join(skill, 'tool.mjs'), 'export {};\n');
  const base = { '--root': root, '--name': 'demo-td', '--out': 'td' };
  assert.throws(() => planExport({ ...base, '--source': '.aikido/spec/private.md' }), /must be in/);
  const argv = ['export', '--root', root, '--source', '.aikido/hard_points/system/demo', '--name', 'demo-td', '--out', 'td'];
  const plan = run(argv, { env });
  assert.deepEqual(plan.unresolvedLinks, ['../../other.md']);
  assert.equal(existsSync(join(root, 'td')), false);
  assert.equal(go(argv).status, 'ok');
  const text = readFileSync(join(root, 'td/SKILL.md'), 'utf8');
  assert.match(text, /^---\nname: demo-td\ndescription: "Use for a demo: yes."\n---\n/);
  assert.match(text, /\]\(references\/a\.md\) \[g\]\(references\/guide\.md#x\)/);
  assert.match(readFileSync(join(root, 'td/references/a.md'), 'utf8'), /\]\(\.\.\/SKILL\.md\)/);
  assert.ok(existsSync(join(root, 'td/scripts/tool.mjs')));

  fakeAtx();
  const before = calls();
  const draft = ['draft', '--name', 'demo-td', '--dir', join(root, 'td'), '--description', 'Demo'];
  const id = run(draft, { env }).planId;
  writeFileSync(join(root, 'td/references/guide.md'), 'Changed\n');
  assert.throws(() => run([...draft, '--confirm', id], { env }), /plan changed/);
  assert.equal(calls(), before);
  assert.equal(go(draft).status, 'ok');
  assert.equal(go(['publish', '--name', 'demo-td', '--tv', '2']).status, 'ok');
  assert.match(calls(), /save-draft -n demo-td --description Demo --sd .*\ncustom def publish -n demo-td --tv 2\n$/);
});

test('the atx workflow is valid, needs an approval before the run and never asks for autonomy', () => {
  const read = readWorkflowMarkdown(readFileSync(new URL('../../.aikido/hard_points/workflows/atx-transformation/1.0.0.workflow.md', import.meta.url), 'utf8'));
  assert.equal(read.status, 'clean');
  assert.deepEqual(validateWorkflow(read.definition).errors, []);
  assert.deepEqual(read.definition.states.map(({ type }) => type), ['task', 'approval', 'task', 'task', 'terminal']);
  assert.ok(simulateWorkflow(read.definition));
  assert.match(read.definition.states[2].prompt, /Never add --autonomous/);
});
