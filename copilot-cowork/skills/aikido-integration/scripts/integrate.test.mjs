import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  abort, apply, check, conflicts, discard, integrate, order, parseConflictText, rebase, resolve, restack, status, SNAPSHOT_SUBJECTS,
} from './integrate.mjs';

const ENV = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const write = (dir, file, text) => writeFileSync(join(dir, file), text);
const read = (dir, file) => readFileSync(join(dir, file), 'utf8');

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'aikido-integrate-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = join(root, 'projet');
  execFileSync('git', ['init', '-q', '-b', 'main', repo]);
  write(repo, 'auth.js', 'ligne1\nligne2\nligne3\nligne4\nligne5\n');
  write(repo, 'notes.md', 'notes\n');
  git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'init');
  /** A task as Core Agent makes it: worktree on task/<name>/1, from HEAD or from a snapshot of uncommitted work. */
  const task = (name, edit, { snapshot = false } = {}) => {
    const branch = `task/${name}/1`, dir = join(root, '.projet.tasks', name);
    let base = 'HEAD';
    if (snapshot) {
      const index = join(root, `index-${name}`);
      const env = { ...ENV, GIT_INDEX_FILE: index };
      execFileSync('git', ['read-tree', 'HEAD'], { cwd: repo, env });
      execFileSync('git', ['add', '-A'], { cwd: repo, env });
      const tree = execFileSync('git', ['write-tree'], { cwd: repo, env, encoding: 'utf8' }).trim();
      base = git(repo, 'commit-tree', tree, '-p', 'HEAD', '-m', SNAPSHOT_SUBJECTS[0]);
    }
    git(repo, 'worktree', 'add', '-q', '-b', branch, dir, base);
    edit(dir);
    git(dir, 'add', '-A'); git(dir, 'commit', '-qm', `Task ${name}`);
    return { branch, dir };
  };
  return { root, repo, task };
}

test('two tasks on different lines of one file: both integrate, linear history, worktrees cleaned', (t) => {
  const { repo, task } = setup(t);
  const a = task('A', dir => write(dir, 'auth.js', 'ligne1 A\nligne2\nligne3\nligne4\nligne5\n'));
  const b = task('B', dir => write(dir, 'auth.js', 'ligne1\nligne2\nligne3\nligne4\nligne5 B\n'));
  const seen = status(repo);
  assert.deepEqual(seen.tasks.map(item => [item.branch, item.prediction]), [[a.branch, 'clean'], [b.branch, 'clean']]);
  assert.deepEqual(seen.tasks[0].overlaps, [{ branch: b.branch, files: ['auth.js'] }]);
  assert.equal(integrate(repo, { branch: a.branch }).state, 'integrated');
  assert.equal(check(repo, { branch: b.branch }).state, 'clean');
  assert.equal(integrate(repo, { branch: b.branch }).state, 'integrated');
  assert.equal(read(repo, 'auth.js'), 'ligne1 A\nligne2\nligne3\nligne4\nligne5 B\n');
  assert.equal(git(repo, 'rev-list', '--merges', '--count', 'HEAD'), '0', 'no merge commit');
  assert.equal(discard(repo, { branch: a.branch }).state, 'discarded');
  assert.equal(discard(repo, { branch: b.branch }).state, 'discarded');
  assert.equal(existsSync(a.dir) || existsSync(b.dir), false);
  assert.equal(git(repo, 'branch', '--list', 'task/*'), '');
});

test('same lines: integration stops in the task worktree, conflicts are listed per hunk, the choice is applied', (t) => {
  const { repo, task } = setup(t);
  const a = task('A', dir => write(dir, 'auth.js', 'ligne1\nligne2 version A\nligne3\nligne4\nligne5\n'));
  const b = task('B', dir => write(dir, 'auth.js', 'ligne1\nligne2 version B\nligne3\nligne4\nligne5\n'));
  assert.equal(integrate(repo, { branch: a.branch }).state, 'integrated');
  assert.deepEqual(check(repo, { branch: b.branch }).conflicts, ['auth.js']);
  const stopped = integrate(repo, { branch: b.branch });
  assert.equal(stopped.state, 'conflict');
  assert.equal(read(repo, 'auth.js'), 'ligne1\nligne2 version A\nligne3\nligne4\nligne5\n', 'project untouched');
  const hunk = conflicts(repo, { branch: b.branch }).files[0].hunks[0];
  assert.deepEqual([hunk.current, hunk.base, hunk.task], ['ligne2 version A\n', 'ligne2\n', 'ligne2 version B\n']);
  const refused = resolve(repo, { branch: b.branch, resolutions: [] });
  assert.equal(refused.state, 'refused');
  const resolved = resolve(repo, { branch: b.branch, resolutions: [{ path: 'auth.js', hunks: [{ index: 0, take: 'custom', text: 'ligne2 version A et B\n' }] }] });
  assert.equal(resolved.state, 'rebased');
  assert.equal(integrate(repo, { branch: b.branch }).state, 'integrated');
  assert.equal(read(repo, 'auth.js'), 'ligne1\nligne2 version A et B\nligne3\nligne4\nligne5\n');
});

test('abort puts the task back as it was', (t) => {
  const { repo, task } = setup(t);
  const a = task('A', dir => write(dir, 'auth.js', 'x\n'));
  const b = task('B', dir => write(dir, 'auth.js', 'y\n'));
  integrate(repo, { branch: a.branch });
  const tip = git(repo, 'rev-parse', b.branch);
  assert.equal(rebase(repo, { branch: b.branch }).state, 'conflict');
  assert.equal(abort(repo, { branch: b.branch }).state, 'aborted');
  assert.equal(git(repo, 'rev-parse', b.branch), tip);
});

test('snapshot of uncommitted work: never committed, never lost; only the task is integrated', (t) => {
  const { repo, task } = setup(t);
  write(repo, 'notes.md', 'notes en cours\n');
  const a = task('A', dir => write(dir, 'auth.js', 'nouvelle auth\n'), { snapshot: true });
  assert.deepEqual(status(repo).tasks[0].files, ['auth.js'], 'snapshot is not part of the task');
  const done = integrate(repo, { branch: a.branch });
  assert.equal(done.state, 'integrated');
  assert.deepEqual(done.files, ['auth.js']);
  assert.equal(read(repo, 'auth.js'), 'nouvelle auth\n');
  assert.equal(git(repo, 'show', 'HEAD:notes.md'), 'notes', 'the person\'s work is not committed');
  assert.equal(read(repo, 'notes.md'), 'notes en cours\n', 'and is still in the working tree');
  assert.equal(git(repo, 'log', '--format=%s', '-3').includes(SNAPSHOT_SUBJECTS[0]), false);
});

test('apply writes without a commit; refused over the person\'s changes on the same files', (t) => {
  const { repo, task } = setup(t);
  const a = task('A', dir => { write(dir, 'auth.js', 'nouvelle auth\n'); write(dir, 'doc.md', 'doc\n'); });
  write(repo, 'auth.js', 'mon travail\n');
  const refused = apply(repo, { branch: a.branch });
  assert.equal(refused.state, 'refused');
  assert.deepEqual(refused.conflicts, ['auth.js']);
  git(repo, 'checkout', '--', 'auth.js');
  const head = git(repo, 'rev-parse', 'HEAD');
  assert.equal(apply(repo, { branch: a.branch }).state, 'proposed');
  assert.equal(read(repo, 'doc.md'), 'doc\n');
  assert.equal(git(repo, 'rev-parse', 'HEAD'), head, 'no commit');
});

test('apply accepts a file the person changed before the task started (snapshot), and refuses later edits', (t) => {
  const { repo, task } = setup(t);
  write(repo, 'learned.md', '# Learned\n');
  const a = task('A', dir => write(dir, 'learned.md', '# Learned\n- rule\n'), { snapshot: true });
  assert.deepEqual(status(repo).tasks[0].touchesYourChanges, ['learned.md'], 'untracked in the target, as when the task started');
  const head = git(repo, 'rev-parse', 'HEAD');
  assert.equal(apply(repo, { branch: a.branch }).state, 'proposed');
  assert.equal(read(repo, 'learned.md'), '# Learned\n- rule\n');
  assert.equal(git(repo, 'rev-parse', 'HEAD'), head, 'no commit');
  const b = task('B', dir => write(dir, 'learned.md', '# Learned\n- rule\n- other\n'), { snapshot: true });
  write(repo, 'learned.md', 'edited by the person\n');
  const refused = apply(repo, { branch: b.branch });
  assert.equal(refused.state, 'refused');
  assert.deepEqual(refused.conflicts, ['learned.md']);
});

test('integrate refuses when the person has uncommitted changes on the task files', (t) => {
  const { repo, task } = setup(t);
  const a = task('A', dir => write(dir, 'auth.js', 'nouvelle auth\n'));
  write(repo, 'auth.js', 'mon travail\n');
  const refused = integrate(repo, { branch: a.branch });
  assert.equal(refused.state, 'refused');
  assert.equal(read(repo, 'auth.js'), 'mon travail\n');
});

test('order puts clean tasks first and predicts the conflict; restack keeps clean tasks ready and leaves the conflict intact', (t) => {
  const { repo, task } = setup(t);
  const a = task('A', dir => write(dir, 'auth.js', 'ligne1\nligne2 A\nligne3\nligne4\nligne5\n'));
  const b = task('B', dir => write(dir, 'auth.js', 'ligne1\nligne2 B\nligne3\nligne4\nligne5\n'));
  const c = task('C', dir => write(dir, 'notes.md', 'notes C\n'));
  const planned = order(repo);
  assert.equal(planned.steps[0].branch, c.branch, 'no overlap first');
  assert.deepEqual(planned.steps.map(step => step.prediction), ['clean', 'clean', 'conflict']);
  integrate(repo, { branch: a.branch });
  const tipB = git(repo, 'rev-parse', b.branch);
  const restacked = restack(repo, { except: [a.branch] });
  assert.deepEqual(restacked.tasks.map(item => [item.branch, item.state]), [[b.branch, 'conflict'], [c.branch, 'rebased']]);
  assert.equal(git(repo, 'rev-parse', b.branch), tipB, 'conflicting task left as it was');
  assert.equal(git(repo, 'merge-base', '--is-ancestor', 'main', c.branch), '', 'C now starts from main');
});

test('delete/modify conflict is a whole-file choice', (t) => {
  const { repo, task } = setup(t);
  const a = task('A', dir => git(dir, 'rm', '-q', 'notes.md'));
  const b = task('B', dir => write(dir, 'notes.md', 'notes B\n'));
  integrate(repo, { branch: a.branch });
  assert.equal(rebase(repo, { branch: b.branch }).state, 'conflict');
  const file = conflicts(repo, { branch: b.branch }).files[0];
  assert.equal(file.kind, 'deleted-in-current');
  assert.deepEqual(file.choices, ['current', 'task', 'delete', 'custom']);
  assert.equal(resolve(repo, { branch: b.branch, resolutions: [{ path: 'notes.md', take: 'task' }] }).state, 'rebased');
  integrate(repo, { branch: b.branch });
  assert.equal(read(repo, 'notes.md'), 'notes B\n');
});

test('squash integrates the task as one commit; discard refuses a task not integrated unless forced', (t) => {
  const { repo, task } = setup(t);
  const a = task('A', dir => { write(dir, 'auth.js', 'v1\n'); git(dir, 'commit', '-qam', 'step 1'); write(dir, 'auth.js', 'v2\n'); });
  const b = task('B', dir => write(dir, 'notes.md', 'B\n'));
  const before = git(repo, 'rev-parse', 'HEAD');
  assert.equal(integrate(repo, { branch: a.branch, squash: true, message: 'Auth class' }).commits, 1);
  assert.equal(git(repo, 'log', '-1', '--format=%s'), 'Auth class');
  assert.equal(git(repo, 'rev-parse', 'HEAD~1'), before);
  assert.equal(discard(repo, { branch: b.branch }).state, 'refused');
  assert.equal(discard(repo, { branch: b.branch, force: true }).state, 'discarded');
});

test('parseConflictText keeps plain text and splits diff3 hunks', () => {
  const segments = parseConflictText('a\n<<<<<<< HEAD\nx\n||||||| base\nb\n=======\ny\n>>>>>>> task\nz\n');
  assert.deepEqual(segments, [{ text: 'a\n' }, { hunk: { current: 'x\n', base: 'b\n', task: 'y\n' } }, { text: 'z\n' }]);
});

test('CLI: one JSON object, exit 0 when done, 2 on conflict, 1 on error', (t) => {
  const { repo, task } = setup(t);
  const a = task('A', dir => write(dir, 'auth.js', 'x\n'));
  const b = task('B', dir => write(dir, 'auth.js', 'y\n'));
  const cli = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('./integrate.mjs', import.meta.url)), ...args], { encoding: 'utf8', env: ENV });
  const ok = cli('integrate', '--repo', repo, '--branch', a.branch);
  assert.equal(ok.status, 0);
  assert.equal(JSON.parse(ok.stdout).state, 'integrated');
  const conflict = cli('check', '--repo', repo, '--branch', b.branch);
  assert.equal(conflict.status, 2);
  assert.equal(JSON.parse(conflict.stdout).schemaVersion, 'integration-result/1');
  const wrong = cli('check', '--repo', repo, '--branch', '../x');
  assert.equal(wrong.status, 1);
  assert.equal(JSON.parse(wrong.stdout).code, 'invalid_branch');
});

test('restack only moves tasks aimed at the same branch, and never a task that is still running', async (t) => {
  const { repo, task } = setup(t);
  const { setTarget, operations } = await import('./integrate.mjs');
  const a = task('A', dir => write(dir, 'auth.js', 'A\n'));
  const other = task('Other', dir => write(dir, 'notes.md', 'other\n'));
  const running = task('Running', dir => write(dir, 'doc.md', 'doc\n'));
  setTarget(repo, { branch: other.branch, target: 'feature-x' });
  write(running.dir, 'doc.md', 'en cours\n');
  operations.integrate(repo, { branch: a.branch });
  const tipOther = git(repo, 'rev-parse', other.branch), tipRunning = git(repo, 'rev-parse', running.branch);
  const restacked = operations.restack(repo, { except: [a.branch] });
  assert.deepEqual(restacked.tasks.map(item => [item.branch, item.state]), [[running.branch, 'skipped']]);
  assert.equal(git(repo, 'rev-parse', other.branch), tipOther, 'other target untouched');
  assert.equal(git(repo, 'rev-parse', running.branch), tipRunning, 'running task untouched');
  assert.equal(read(running.dir, 'doc.md'), 'en cours\n', 'its work in progress untouched');
});

test('one integration at a time per repository', async (t) => {
  const { repo } = setup(t);
  const { withLock } = await import('./integrate.mjs');
  const inner = withLock(repo, () => {
    assert.throws(() => withLock(repo, () => 'second', { wait: 150 }), { code: 'locked' });
    return 'first';
  });
  assert.equal(inner, 'first');
  assert.equal(withLock(repo, () => 'after'), 'after', 'lock released');
});
