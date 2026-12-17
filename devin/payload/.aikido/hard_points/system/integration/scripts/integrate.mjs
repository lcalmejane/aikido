#!/usr/bin/env node
// AI-KIDO integration engine: deterministic, dependency-free integration of task branches (git CLI only, git >= 2.38).
// One JSON object on stdout (integration-result/1); human text on stderr. Exit 0 = done, 2 = conflict or refused, 1 = error.
// Rules: never push; never write over the person's uncommitted work; never commit a working-tree snapshot; a conflict is
// reported, never guessed — a person or an agent chooses, then `resolve` applies the choice.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync, mkdirSync, openSync, closeSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCHEMA = 'integration-result/1';
/** Subjects of commits that hold the person's uncommitted work at task start: kept out of every integration. */
export const SNAPSHOT_SUBJECTS = Object.freeze(['AI-KIDO: working tree snapshot', 'Tatami: working tree snapshot']);
export const TASK_PREFIX = 'task/';
const ENV = { ...process.env, LC_ALL: 'C', GIT_EDITOR: 'true', GIT_SEQUENCE_EDITOR: 'true', GIT_TERMINAL_PROMPT: '0',
  GIT_AUTHOR_NAME: process.env.GIT_AUTHOR_NAME ?? 'AI-KIDO', GIT_AUTHOR_EMAIL: process.env.GIT_AUTHOR_EMAIL ?? 'aikido@localhost',
  GIT_COMMITTER_NAME: process.env.GIT_COMMITTER_NAME ?? 'AI-KIDO', GIT_COMMITTER_EMAIL: process.env.GIT_COMMITTER_EMAIL ?? 'aikido@localhost' };
const MAX_HUNK = 64 * 1024;

export class IntegrationError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

function run(cwd, args, { input, allowFail = false } = {}) {
  try {
    const stdout = execFileSync('git', ['-c', 'core.quotepath=off', '-c', 'merge.conflictStyle=diff3', ...args],
      { cwd, env: ENV, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });
    return { code: 0, stdout, stderr: '' };
  } catch (error) {
    if (!allowFail) throw new IntegrationError('git_failed', `git ${args.slice(0, 3).join(' ')}: ${String(error.stderr || error.message).trim().slice(0, 600)}`);
    return { code: error.status ?? 1, stdout: String(error.stdout ?? ''), stderr: String(error.stderr ?? '') };
  }
}
const git = (cwd, args, options) => run(cwd, args, options).stdout;
const lines = (text) => text.split('\n').map(line => line.trim()).filter(Boolean);
const result = (operation, state, fields = {}) => ({ schemaVersion: SCHEMA, operation, state, ...fields });
const rev = (cwd, ref) => git(cwd, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]).trim();

function safeBranch(branch) {
  if (typeof branch !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,200}$/.test(branch) || branch.includes('..') || branch.endsWith('/'))
    throw new IntegrationError('invalid_branch', `Invalid branch name: ${String(branch).slice(0, 80)}`);
  return branch;
}

/** Top-level directory of the repository that holds `dir`. */
export function repoRoot(dir) { return git(resolvePath(dir), ['rev-parse', '--show-toplevel']).trim(); }

/** Worktrees of the repository: path, head and branch (null when detached). */
export function worktrees(repo) {
  const list = [];
  let current;
  for (const line of git(repo, ['worktree', 'list', '--porcelain']).split('\n')) {
    if (line.startsWith('worktree ')) { current = { path: line.slice(9), head: null, branch: null }; list.push(current); }
    else if (current && line.startsWith('HEAD ')) current.head = line.slice(5);
    else if (current && line.startsWith('branch refs/heads/')) current.branch = line.slice(18);
  }
  return list;
}
/** Worktree where `branch` is checked out, including while a rebase holds it detached. */
export function worktreeOf(repo, branch) {
  for (const item of worktrees(repo)) {
    if (item.branch === branch) return item.path;
    if (item.branch || !existsSync(item.path)) continue;
    for (const state of ['rebase-merge', 'rebase-apply']) {
      const file = resolvePath(item.path, git(item.path, ['rev-parse', '--git-path', `${state}/head-name`]).trim());
      if (existsSync(file) && readFileSync(file, 'utf8').trim() === `refs/heads/${branch}`) return item.path;
    }
  }
  return null;
}

function inProgress(dir) {
  const path = (name) => git(dir, ['rev-parse', '--git-path', name]).trim();
  const at = (name) => existsSync(resolvePath(dir, path(name)));
  if (at('rebase-merge') || at('rebase-apply')) return 'rebase';
  if (at('MERGE_HEAD')) return 'merge';
  if (at('CHERRY_PICK_HEAD')) return 'cherry-pick';
  return null;
}
function currentBranch(dir) { const out = run(dir, ['symbolic-ref', '--quiet', '--short', 'HEAD'], { allowFail: true }); return out.code === 0 ? out.stdout.trim() : null; }
function dirtyPaths(dir) {
  return git(dir, ['status', '--porcelain', '-z', '--untracked-files=all']).split('\0').filter(Boolean)
    .filter(entry => entry.length > 3).map(entry => entry.slice(3));
}
/** Files whose working copy in `dir` differs from their version at `rev` (missing on either side counts). */
function changedSince(dir, rev, files) {
  return files.filter(file => {
    const wanted = run(dir, ['rev-parse', '--verify', '--quiet', `${rev}:${file}`], { allowFail: true }).stdout.trim();
    const present = existsSync(join(dir, file)) && statSync(join(dir, file)).isFile();
    const actual = present ? git(dir, ['hash-object', '--', file]).trim() : '';
    return wanted !== actual;
  });
}
function commitPending(dir, message) {
  if (!dirtyPaths(dir).length) return false;
  git(dir, ['add', '-A']);
  if (run(dir, ['diff', '--cached', '--quiet'], { allowFail: true }).code === 0) return false;
  git(dir, ['commit', '--quiet', '--no-verify', '-m', message]);
  return true;
}

/**
 * Where the task's own work starts: after the working-tree snapshot when there is one (the person's uncommitted work at
 * task start), otherwise at the merge base with the target. `files` are the files the task itself changed.
 */
export function taskBase(repo, branch, onto) {
  const tip = rev(repo, branch);
  const target = rev(repo, onto);
  const mergeBase = run(repo, ['merge-base', target, tip], { allowFail: true }).stdout.trim();
  if (!mergeBase) throw new IntegrationError('unrelated_history', `${branch} has no common history with ${onto}.`);
  let from = mergeBase, snapshot = null;
  const first = lines(git(repo, ['rev-list', '--reverse', '--first-parent', `${mergeBase}..${tip}`]))[0];
  if (first && SNAPSHOT_SUBJECTS.includes(git(repo, ['log', '-1', '--format=%s', first]).trim())) { from = first; snapshot = first; }
  const files = lines(git(repo, ['diff', '--name-only', '--no-renames', from, tip]));
  return { tip, target, mergeBase, from, snapshot, files };
}

/** Three-way merge of the task's own work (from..tip) onto `target`, without touching any working tree or ref. */
function mergeTask(repo, from, tip, target) {
  // Temporary commits sharing a root with the tree of `from`: the merge base is then exactly `from` (git >= 2.38).
  const tree = (ref) => git(repo, ['rev-parse', `${ref}^{tree}`]).trim();
  const root = git(repo, ['commit-tree', tree(from), '-m', 'integration base']).trim();
  const ours = git(repo, ['commit-tree', tree(target), '-p', root, '-m', 'integration target']).trim();
  const theirs = git(repo, ['commit-tree', tree(tip), '-p', root, '-m', 'integration task']).trim();
  const merged = run(repo, ['merge-tree', '--write-tree', '--name-only', '--no-messages', ours, theirs], { allowFail: true });
  const out = lines(merged.stdout);
  if (merged.code === 0) return { clean: true, tree: out[0], conflicts: [] };
  if (merged.code === 1) return { clean: false, tree: out[0], conflicts: [...new Set(out.slice(1))] };
  throw new IntegrationError('merge_tree_failed', merged.stderr.trim().slice(0, 600) || 'git merge-tree failed (git >= 2.38 required).');
}

function pendingBranches(repo, prefix = TASK_PREFIX) {
  return lines(git(repo, ['for-each-ref', '--format=%(refname:short)', `refs/heads/${prefix}`]));
}

/** Records the branch a task will be integrated into (git config of the task branch), read by `restack`. */
export function setTarget(repo, { branch, target }) {
  repo = repoRoot(repo); safeBranch(branch); safeBranch(target);
  git(repo, ['config', `branch.${branch}.aikidoTarget`, target]);
  return result('setTarget', 'ok', { branch, target });
}
export function targetOf(repo, branch) {
  const out = run(repo, ['config', '--get', `branch.${branch}.aikidoTarget`], { allowFail: true });
  return out.code === 0 ? out.stdout.trim() : null;
}

/**
 * One integration at a time per repository, across processes (Core Agent, CLI, several people): an exclusive lock file
 * in the common git directory; a lock older than `stale` ms (crashed process) is taken over.
 */
export function withLock(repo, action, { wait = 30_000, stale = 10 * 60_000 } = {}) {
  const common = resolvePath(repo, git(repo, ['rev-parse', '--git-common-dir']).trim());
  const file = join(common, 'aikido-integrate.lock');
  const until = Date.now() + wait;
  for (;;) {
    try { closeSync(openSync(file, 'wx')); break; }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      try { if (Date.now() - statSync(file).mtimeMs > stale) { unlinkSync(file); continue; } } catch { continue; }
      if (Date.now() > until) throw new IntegrationError('locked', 'Another integration is running on this repository; try again.');
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
  try { return action(); } finally { try { unlinkSync(file); } catch { /* already gone */ } }
}

/** Task branches waiting to be integrated, with what each changes, how it would merge, and where they overlap. */
export function status(repo, { onto, prefix = TASK_PREFIX } = {}) {
  repo = repoRoot(repo);
  const target = onto ?? currentBranch(repo) ?? 'HEAD';
  const dirty = new Set(dirtyPaths(repo));
  const tasks = [];
  for (const branch of pendingBranches(repo, prefix)) {
    const base = taskBase(repo, branch, target);
    const worktree = worktreeOf(repo, branch);
    const merged = run(repo, ['merge-base', '--is-ancestor', base.tip, base.target], { allowFail: true }).code === 0;
    const busy = worktree ? inProgress(worktree) : null;
    const prediction = merged || !base.files.length ? null : mergeTask(repo, base.from, base.tip, base.target);
    tasks.push({ branch, worktree, tip: base.tip, from: base.from, snapshot: Boolean(base.snapshot), files: base.files,
      merged, inProgress: busy, pendingChanges: worktree ? dirtyPaths(worktree).length : 0,
      prediction: merged ? 'merged' : !base.files.length ? 'unchanged' : prediction.clean ? 'clean' : 'conflict',
      ...(prediction && !prediction.clean ? { conflicts: prediction.conflicts } : {}),
      touchesYourChanges: base.files.filter(file => dirty.has(file)) });
  }
  for (const task of tasks) {
    task.overlaps = tasks.filter(other => other !== task && !other.merged)
      .map(other => ({ branch: other.branch, files: other.files.filter(file => task.files.includes(file)) })).filter(item => item.files.length);
  }
  return result('status', 'ok', { repo, onto: target, inProgress: inProgress(repo), tasks });
}

/** Would the task merge cleanly onto `onto`? Nothing is written. */
export function check(repo, { branch, onto }) {
  repo = repoRoot(repo); safeBranch(branch);
  const target = onto ?? currentBranch(repo) ?? 'HEAD';
  const base = taskBase(repo, branch, target);
  if (!base.files.length) return result('check', 'unchanged', { branch, onto: target, files: [] });
  const merged = mergeTask(repo, base.from, base.tip, base.target);
  return result('check', merged.clean ? 'clean' : 'conflict', { branch, onto: target, files: base.files, snapshot: Boolean(base.snapshot),
    ...(merged.clean ? {} : { conflicts: merged.conflicts }) });
}

/**
 * Integration order for several tasks: clean merges first, each simulated on top of the previous ones; the tasks that
 * would conflict at their turn are listed with their files. Nothing is written (only unreferenced objects).
 */
export function order(repo, { branches, onto } = {}) {
  repo = repoRoot(repo);
  const target = onto ?? currentBranch(repo) ?? 'HEAD';
  const candidates = (branches?.length ? branches.map(safeBranch) : pendingBranches(repo)).map(branch => ({ branch, ...taskBase(repo, branch, target) }))
    .filter(task => task.files.length && run(repo, ['merge-base', '--is-ancestor', task.tip, task.target], { allowFail: true }).code !== 0);
  const overlap = (task) => candidates.filter(other => other !== task && other.files.some(file => task.files.includes(file))).length;
  candidates.sort((a, b) => overlap(a) - overlap(b) || a.branch.localeCompare(b.branch));
  let head = rev(repo, target);
  const steps = [];
  for (const task of candidates) {
    const merged = mergeTask(repo, task.from, task.tip, head);
    if (merged.clean) head = git(repo, ['commit-tree', merged.tree, '-p', head, '-m', `simulated ${task.branch}`]).trim();
    steps.push({ branch: task.branch, prediction: merged.clean ? 'clean' : 'conflict', files: task.files, ...(merged.clean ? {} : { conflicts: merged.conflicts }) });
  }
  return result('order', steps.some(step => step.prediction === 'conflict') ? 'conflict' : 'clean', { onto: target, steps });
}

function taskWorktree(repo, branch) {
  const dir = worktreeOf(repo, branch);
  if (!dir) throw new IntegrationError('no_worktree', `${branch} is not checked out in a worktree; create one with: git worktree add <dir> ${branch}`);
  return dir;
}

function conflictState(repo, branch, dir, operation) {
  const report = conflicts(repo, { branch });
  return result(operation, 'conflict', { branch, worktree: dir, rebasing: true, conflicts: report.files.map(file => file.path),
    files: report.files, next: 'Choose per conflict, then run resolve (or abort).' });
}

/**
 * Replays the task's own commits onto `onto` inside its worktree (snapshot excluded). Pending changes in the worktree
 * are committed first. On conflict the rebase stays open: read `conflicts`, then `resolve` or `abort`.
 */
export function rebase(repo, { branch, onto, message = 'AI-KIDO: pending task changes' }) {
  repo = repoRoot(repo); safeBranch(branch);
  const target = onto ?? currentBranch(repo) ?? 'HEAD';
  const dir = taskWorktree(repo, branch);
  const busy = inProgress(dir);
  if (busy === 'rebase') return conflictState(repo, branch, dir, 'rebase');
  if (busy) return result('rebase', 'refused', { branch, reason: `A ${busy} is in progress in ${dir}.` });
  commitPending(dir, message);
  const base = taskBase(repo, branch, target);
  if (base.from === base.target || run(repo, ['merge-base', '--is-ancestor', base.target, base.tip], { allowFail: true }).code === 0 && !base.snapshot)
    return result('rebase', 'unchanged', { branch, onto: target, files: base.files, reason: 'Already based on the target.' });
  const done = run(dir, ['rebase', '--quiet', '--onto', base.target, base.from, branch], { allowFail: true });
  if (done.code !== 0) {
    if (inProgress(dir) === 'rebase') return conflictState(repo, branch, dir, 'rebase');
    throw new IntegrationError('rebase_failed', done.stderr.trim().slice(0, 600));
  }
  return result('rebase', 'rebased', { branch, onto: target, tip: rev(repo, branch), files: base.files });
}

/** Splits a diff3-conflicted text into plain segments and hunks (current = target side, task = the task's side). */
export function parseConflictText(text) {
  const segments = [];
  const all = text.split(/(?<=\n)/);
  let i = 0, plain = '';
  while (i < all.length) {
    if (!all[i].startsWith('<<<<<<< ')) { plain += all[i]; i += 1; continue; }
    if (plain) { segments.push({ text: plain }); plain = ''; }
    const hunk = { current: '', base: '', task: '' };
    let part = 'current';
    i += 1;
    for (; i < all.length; i += 1) {
      const line = all[i];
      if (line.startsWith('||||||| ')) { part = 'base'; continue; }
      if (line === '=======\n' || line === '=======') { part = 'task'; continue; }
      if (line.startsWith('>>>>>>> ')) { i += 1; break; }
      hunk[part] += line;
    }
    segments.push({ hunk });
  }
  if (plain) segments.push({ text: plain });
  return segments;
}

const show = (dir, spec) => { const out = run(dir, ['show', spec], { allowFail: true }); return out.code === 0 ? out.stdout : null; };

/** Conflicts of an open rebase, for a person or an agent to choose: per file, per hunk, with both sides and the base. */
export function conflicts(repo, { branch }) {
  repo = repoRoot(repo); safeBranch(branch);
  const dir = taskWorktree(repo, branch);
  if (inProgress(dir) !== 'rebase') return { ...result('conflicts', 'none', { branch }), files: [] };
  const stages = new Map();
  for (const line of git(dir, ['ls-files', '-u', '-z']).split('\0').filter(Boolean)) {
    const [meta, path] = line.split('\t');
    const stage = Number(meta.split(' ')[2]);
    stages.set(path, [...(stages.get(path) ?? []), stage]);
  }
  const step = git(dir, ['rev-parse', '--git-path', 'rebase-merge/stopped-sha'], { allowFail: true }).trim();
  const stopped = step && existsSync(resolvePath(dir, step)) ? readFileSync(resolvePath(dir, step), 'utf8').trim() : null;
  const files = [];
  for (const [path, present] of stages) {
    const kind = !present.includes(2) ? 'deleted-in-current' : !present.includes(3) ? 'deleted-in-task' : !present.includes(1) ? 'added-in-both' : 'content';
    const text = existsSync(join(dir, path)) ? readFileSync(join(dir, path), 'utf8') : null;
    const binary = text !== null && text.includes('\0');
    const hunks = text !== null && !binary && kind !== 'deleted-in-current' && kind !== 'deleted-in-task'
      ? parseConflictText(text).filter(segment => segment.hunk).map((segment, index) => ({ index, ...Object.fromEntries(Object.entries(segment.hunk)
        .map(([key, value]) => [key, value.length > MAX_HUNK ? `${value.slice(0, MAX_HUNK)}\n[truncated]` : value])) })) : [];
    files.push({ path, kind, binary, hunks,
      choices: hunks.length ? ['current', 'task', 'both', 'base', 'custom'] : ['current', 'task', 'delete', 'custom'] });
  }
  return { ...result('conflicts', files.length ? 'conflict' : 'resolved', { branch, worktree: dir, ...(stopped ? { taskCommit: stopped } : {}) }), files };
}

/**
 * Applies chosen resolutions, then continues the rebase. `resolutions`: [{ path, take?: current|task|delete|custom,
 * content?, hunks?: [{ index, take: current|task|both|base|custom, text? }] }]. Every conflicted file must be covered.
 */
export function resolve(repo, { branch, resolutions }) {
  repo = repoRoot(repo); safeBranch(branch);
  const dir = taskWorktree(repo, branch);
  if (inProgress(dir) !== 'rebase') return result('resolve', 'refused', { branch, reason: 'No rebase in progress for this task.' });
  if (!Array.isArray(resolutions)) throw new IntegrationError('invalid_resolutions', 'resolutions must be an array.');
  const open = conflicts(repo, { branch }).files;
  const byPath = new Map(resolutions.map(item => [item?.path, item]));
  const missing = open.filter(file => !byPath.has(file.path)).map(file => file.path);
  if (missing.length) return result('resolve', 'refused', { branch, reason: 'Every conflicted file needs a resolution.', conflicts: missing });
  for (const file of open) {
    const choice = byPath.get(file.path);
    const target = join(dir, file.path);
    if (choice.hunks && file.hunks.length) {
      const picks = new Map(choice.hunks.map(item => [item.index, item]));
      if (file.hunks.some(hunk => !picks.has(hunk.index))) return result('resolve', 'refused', { branch, reason: `Every hunk of ${file.path} needs a choice.`, conflicts: [file.path] });
      let index = 0, out = '';
      for (const segment of parseConflictText(readFileSync(target, 'utf8'))) {
        if (!segment.hunk) { out += segment.text; continue; }
        const pick = picks.get(index); index += 1;
        const take = pick.take;
        if (take === 'current') out += segment.hunk.current;
        else if (take === 'task') out += segment.hunk.task;
        else if (take === 'base') out += segment.hunk.base;
        else if (take === 'both') out += segment.hunk.current + segment.hunk.task;
        else if (take === 'custom' && typeof pick.text === 'string') out += pick.text;
        else throw new IntegrationError('invalid_resolutions', `Unknown choice for ${file.path} hunk ${pick.index}.`);
      }
      writeFileSync(target, out);
      git(dir, ['add', '--', file.path]);
      continue;
    }
    const take = choice.take;
    if (take === 'delete') { git(dir, ['rm', '--quiet', '--force', '--ignore-unmatch', '--', file.path]); continue; }
    let content;
    if (take === 'current') content = show(dir, `:2:${file.path}`);
    else if (take === 'task') content = show(dir, `:3:${file.path}`);
    else if (take === 'custom' && typeof choice.content === 'string') content = choice.content;
    else throw new IntegrationError('invalid_resolutions', `Unknown choice for ${file.path}.`);
    if (content === null) { git(dir, ['rm', '--quiet', '--force', '--ignore-unmatch', '--', file.path]); continue; }
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
    git(dir, ['add', '--', file.path]);
  }
  const markers = run(dir, ['diff', '--cached', '--check'], { allowFail: true });
  if (/leftover conflict marker/.test(markers.stdout + markers.stderr)) return result('resolve', 'refused', { branch, reason: 'Conflict markers remain in the resolution.' });
  const next = run(dir, ['rebase', '--continue'], { allowFail: true });
  if (inProgress(dir) === 'rebase') return conflictState(repo, branch, dir, 'resolve');
  if (next.code !== 0) throw new IntegrationError('rebase_failed', next.stderr.trim().slice(0, 600));
  return result('resolve', 'rebased', { branch, tip: rev(repo, branch) });
}

/** Abandons an open rebase: the task branch goes back to where it was. */
export function abort(repo, { branch }) {
  repo = repoRoot(repo); safeBranch(branch);
  const dir = taskWorktree(repo, branch);
  if (inProgress(dir) !== 'rebase') return result('abort', 'unchanged', { branch });
  git(dir, ['rebase', '--abort']);
  return result('abort', 'aborted', { branch, tip: rev(repo, branch) });
}

function intersect(files, paths) { const set = new Set(paths); return files.filter(file => set.has(file)); }

/**
 * Integrates a task: rebase onto the target in its worktree (snapshot excluded), optional squash, then fast-forward of
 * the target. The target's working tree is only touched by a fast-forward, refused when it has changes on those files.
 */
export function integrate(repo, { branch, into, squash = false, message }) {
  repo = repoRoot(repo); safeBranch(branch);
  const busy = inProgress(repo);
  if (busy) return result('integrate', 'refused', { branch, reason: `A ${busy} is in progress in ${repo}.` });
  const active = currentBranch(repo);
  const target = into ?? active;
  if (!target) return result('integrate', 'refused', { branch, reason: 'Detached HEAD: name the target branch with --into.' });
  safeBranch(target);
  const rebased = rebase(repo, { branch, onto: target });
  if (rebased.state === 'conflict' || rebased.state === 'refused') return { ...rebased, operation: 'integrate' };
  const before = rev(repo, target);
  const files = lines(git(repo, ['diff', '--name-only', '--no-renames', before, branch]));
  if (!files.length) return result('integrate', 'unchanged', { branch, into: target, files });
  if (squash) {
    const dir = taskWorktree(repo, branch);
    git(dir, ['reset', '--soft', before]);
    git(dir, ['commit', '--quiet', '--no-verify', '-m', message || `Integrate ${branch}`]);
  }
  const tip = rev(repo, branch);
  if (active === target) {
    const touched = intersect(files, dirtyPaths(repo));
    if (touched.length) return result('integrate', 'refused', { branch, into: target, files, conflicts: touched,
      reason: 'You have uncommitted changes on files of this task: commit or stash them, then integrate again.' });
    const ff = run(repo, ['merge', '--ff-only', '--quiet', tip], { allowFail: true });
    if (ff.code !== 0) return result('integrate', 'refused', { branch, into: target, files, reason: ff.stderr.trim().slice(0, 400) });
  } else {
    if (run(repo, ['merge-base', '--is-ancestor', before, tip], { allowFail: true }).code !== 0)
      return result('integrate', 'refused', { branch, into: target, reason: `${target} moved during integration; run again.` });
    git(repo, ['update-ref', `refs/heads/${target}`, tip, before]);
  }
  return result('integrate', 'integrated', { branch, into: target, files, commits: lines(git(repo, ['rev-list', `${before}..${tip}`])).length, tip });
}

/** Writes the task's own changes into the working tree, without any commit (refused when they do not apply cleanly). */
export function apply(repo, { branch, threeWay = false }) {
  repo = repoRoot(repo); safeBranch(branch);
  const busy = inProgress(repo);
  if (busy) return result('apply', 'refused', { branch, reason: `A ${busy} is in progress in ${repo}.` });
  const dir = worktreeOf(repo, branch);
  if (dir && !inProgress(dir)) commitPending(dir, 'AI-KIDO: pending task changes');
  const base = taskBase(repo, branch, currentBranch(repo) ?? 'HEAD');
  if (!base.files.length) return result('apply', 'unchanged', { branch, files: [] });
  // Only the person's real edits block: a modified or untracked file still equal to the task's starting point is safe.
  const touched = changedSince(repo, base.from, intersect(base.files, dirtyPaths(repo)));
  if (touched.length && !threeWay) return result('apply', 'refused', { branch, files: base.files, conflicts: touched,
    reason: 'You have uncommitted changes on files of this task.' });
  const patch = git(repo, ['diff', '--binary', '--no-renames', base.from, base.tip]);
  const args = ['apply', '--whitespace=nowarn', ...(threeWay ? ['--3way'] : [])];
  const checked = run(repo, [...args, '--check', '-'], { input: patch, allowFail: true });
  if (checked.code !== 0) {
    const merged = mergeTask(repo, base.from, base.tip, base.target);
    return result('apply', 'refused', { branch, files: base.files, conflicts: merged.conflicts.length ? merged.conflicts : base.files,
      reason: 'The changes do not apply on the current files: rebase the task first.' });
  }
  run(repo, [...args, '-'], { input: patch });
  return result('apply', 'proposed', { branch, files: base.files });
}

/** Removes the task's worktree and branch. Refused while not integrated, unless `force`. */
export function discard(repo, { branch, into, force = false }) {
  repo = repoRoot(repo); safeBranch(branch);
  if (!rev(repo, branch)) return result('discard', 'unchanged', { branch });
  const target = into ?? currentBranch(repo) ?? 'HEAD';
  const base = taskBase(repo, branch, target);
  const integrated = !base.files.length || run(repo, ['merge-base', '--is-ancestor', base.tip, base.target], { allowFail: true }).code === 0;
  if (!integrated && !force) return result('discard', 'refused', { branch, files: base.files, reason: 'Not integrated: pass force to drop it.' });
  const dir = worktreeOf(repo, branch);
  if (dir) {
    if (inProgress(dir) === 'rebase') run(dir, ['rebase', '--abort'], { allowFail: true });
    run(repo, ['worktree', 'remove', '--force', dir], { allowFail: true });
    if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
    run(repo, ['worktree', 'prune']);
  }
  git(repo, ['branch', '-D', '--quiet', branch]);
  return result('discard', 'discarded', { branch, integrated });
}

/**
 * After an integration: rebases every other waiting task onto the new target, so each stays ready. A task that would
 * conflict is left exactly as it was (rebase aborted) and listed, to be resolved on its own.
 */
export function restack(repo, { onto, except = [], prefix = TASK_PREFIX } = {}) {
  repo = repoRoot(repo);
  const target = onto ?? currentBranch(repo) ?? 'HEAD';
  const tasks = [];
  for (const branch of pendingBranches(repo, prefix)) {
    if (except.includes(branch)) continue;
    const dir = worktreeOf(repo, branch);
    if (!dir) { tasks.push({ branch, state: 'skipped', reason: 'no worktree' }); continue; }
    if (inProgress(dir)) { tasks.push({ branch, state: 'skipped', reason: `${inProgress(dir)} in progress` }); continue; }
    const recorded = targetOf(repo, branch);
    if (recorded && recorded !== target) continue;
    // Uncommitted changes: the task is running (an agent writes there) — rebased at its own integration instead.
    if (dirtyPaths(dir).length) { tasks.push({ branch, state: 'skipped', reason: 'running or pending changes' }); continue; }
    const base = taskBase(repo, branch, target);
    if (!base.files.length || run(repo, ['merge-base', '--is-ancestor', base.tip, base.target], { allowFail: true }).code === 0) continue;
    const done = rebase(repo, { branch, onto: target });
    if (done.state === 'conflict') { abort(repo, { branch }); tasks.push({ branch, state: 'conflict', conflicts: done.conflicts }); }
    else tasks.push({ branch, state: done.state });
  }
  return result('restack', tasks.some(task => task.state === 'conflict') ? 'conflict' : 'ok', { onto: target, tasks });
}

const locked = (operation) => (repo, options) => withLock(repoRoot(repo), () => operation(repo, options));
/** Writing operations run under the repository lock; read-only ones do not wait for it. */
export const operations = { status, check, order, conflicts, setTarget, rebase: locked(rebase), resolve: locked(resolve), abort: locked(abort),
  integrate: locked(integrate), apply: locked(apply), discard: locked(discard), restack: locked(restack) };
const OK = new Set(['ok', 'clean', 'unchanged', 'rebased', 'integrated', 'proposed', 'discarded', 'aborted', 'none', 'resolved']);

export function parseArgs(argv) {
  const [command, ...rest] = argv;
  const options = {};
  const flags = new Set(['squash', 'three-way', 'force']);
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (!arg.startsWith('--')) throw new IntegrationError('invalid_argument', `Unexpected argument: ${arg}`);
    const key = arg.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    if (flags.has(arg.slice(2))) { options[key] = true; continue; }
    const value = rest[i + 1];
    if (value === undefined) throw new IntegrationError('invalid_argument', `Missing value for ${arg}`);
    i += 1;
    if (key === 'branches' || key === 'except') options[key] = [...(options[key] ?? []), value];
    else options[key] = value;
  }
  return { command, options };
}

export function main(argv, { stdin = () => readFileSync(0, 'utf8') } = {}) {
  const { command, options } = parseArgs(argv);
  const operation = operations[command];
  if (!operation) throw new IntegrationError('unknown_command', `Commands: ${Object.keys(operations).join(', ')}`);
  const { repo = '.', input, ...rest } = options;
  if (command === 'resolve') {
    const raw = input === '-' ? stdin() : input ? readFileSync(input, 'utf8') : null;
    if (!raw) throw new IntegrationError('invalid_resolutions', 'resolve needs --input <file> or --input - (JSON).');
    const parsed = JSON.parse(raw);
    rest.resolutions = Array.isArray(parsed) ? parsed : parsed.resolutions;
  }
  return operation(repo, rest);
}

if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const output = main(process.argv.slice(2));
    process.stdout.write(`${JSON.stringify(output)}\n`);
    process.exitCode = OK.has(output.state) ? 0 : 2;
  } catch (error) {
    process.stdout.write(`${JSON.stringify({ schemaVersion: SCHEMA, state: 'error', code: error.code ?? 'error', error: error.message })}\n`);
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
