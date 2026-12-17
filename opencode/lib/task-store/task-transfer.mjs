// Task starting state and result transfer between this workstation and a remote Core Agent (task-seed/1, task-result-bundle/1).
// Same rules as the Core Agent: code leaves the workstation only for one task (its own space on the server), and a result
// is written here only after a preview and its digest. Nothing is pushed, fetched or committed.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, relative, sep } from 'node:path';

const sha = data => createHash('sha256').update(data).digest('hex');
const HEX = /^[a-f0-9]{64}$/;
const failWith = (code, message) => { throw Object.assign(new Error(message), { code }); };

/** Refuses absolute paths, `..`, Git internals, secrets and dependencies, as the Core Agent does. */
export function safeTransferPath(path) {
  if (typeof path !== 'string' || !path || path.includes('\0') || isAbsolute(path) || path.includes('\\')) failWith('invalid_path', 'Invalid file path');
  const clean = normalize(path).split(sep).join('/');
  if (clean !== path || clean.split('/').some(part => !part || part === '..' || part === '.' || part === '.git' || part.startsWith('.env')
    || part === '.ssh' || part === 'secrets' || part === 'credentials' || part === 'node_modules')) failWith('invalid_path', `Path refused: ${path}`);
  return clean;
}
const safe = path => { try { return safeTransferPath(path) === path; } catch { return false; } };

const git = (cwd, args) => execFileSync('git', ['-c', 'safe.directory=*', ...args], { cwd, maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
const hasHead = dir => { try { git(dir, ['rev-parse', '--verify', 'HEAD']); return true; } catch { return false; } };
const isRepoRoot = dir => { try { lstatSync(join(dir, '.git')); return hasHead(dir); } catch { return false; } };

/** Git repositories of the project ("" = root), nested ones down to depth 3, as the Core Agent finds them. */
function projectRepos(root) {
  const found = isRepoRoot(root) ? [''] : [];
  const walk = (dir, depth) => {
    if (depth > 3) return;
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name === '.git' || entry.name === 'node_modules' || entry.name.startsWith('.tatami')) continue;
      const child = join(dir, entry.name);
      if (isRepoRoot(child)) found.push(relative(root, child).split(sep).join('/'));
      walk(child, depth + 1);
    }
  };
  walk(root, 1);
  return found;
}

/** Project files: tracked and untracked but not ignored, per repository; without Git, every safe file. */
export function projectFiles(root) {
  const repos = projectRepos(root);
  if (repos.includes('')) {
    const files = [];
    for (const repo of repos) {
      const out = git(repo ? join(root, repo) : root, ['ls-files', '-co', '--exclude-standard', '-z']).toString('utf8');
      for (const file of out.split('\0').filter(Boolean)) files.push(repo ? `${repo}/${file}` : file);
    }
    return [...new Set(files)].filter(file => safe(file) && !repos.some(repo => repo && file === repo)).sort();
  }
  const files = [];
  const walk = dir => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name), rel = relative(root, full).split(sep).join('/');
      if (!safe(rel) || entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) walk(full); else if (entry.isFile()) files.push(rel);
    }
  };
  walk(root);
  return files.sort();
}
const readOrNull = file => { try { return lstatSync(file).isFile() ? readFileSync(file) : null; } catch { return null; } };

export function projectManifest(root) {
  const manifest = {};
  for (const file of projectFiles(root)) { const content = readOrNull(join(root, file)); if (content) manifest[file] = sha(content); }
  return manifest;
}
export function seedContents(root, paths) {
  return paths.map(path => {
    const content = readOrNull(join(root, safeTransferPath(path)));
    return content ? { path, hash: sha(content), content: content.toString('base64') } : undefined;
  }).filter(Boolean);
}

export const bundleDigest = bundle => sha(Buffer.from(JSON.stringify(bundle.files.map(file => [file.path, file.baseHash, file.hash]))));

/**
 * Writes a task result bundle into this workstation's folder: a file is written when its current content is the task's
 * base, counted present when it already holds the result, otherwise a conflict and nothing is written (all or nothing).
 * Without `confirm` nothing is written (preview); `confirm` must be the preview digest.
 */
export function applyBundle(root, bundle, { confirm } = {}) {
  if (bundle?.schemaVersion !== 'task-result-bundle/1' || !Array.isArray(bundle.files)) failWith('bundle_invalid', 'Invalid result bundle');
  const hex = item => item === null || (typeof item === 'string' && HEX.test(item));
  for (const file of bundle.files) {
    safeTransferPath(file.path);
    if (!hex(file.baseHash) || !hex(file.hash)) failWith('bundle_invalid', `Invalid hash: ${file.path}`);
    if (file.hash !== null && (typeof file.content !== 'string' || sha(Buffer.from(file.content, 'base64')) !== file.hash)) failWith('bundle_invalid', `Content does not match its hash: ${file.path}`);
  }
  const digest = bundleDigest(bundle);
  if (confirm !== undefined && confirm !== digest) failWith('bundle_changed', 'The result changed since the preview; preview again');
  const applied = [], present = [], conflicts = [];
  for (const file of bundle.files) {
    const current = readOrNull(join(root, file.path));
    const hash = current ? sha(current) : null;
    if (hash === file.hash) present.push(file.path);
    else if (hash === file.baseHash) applied.push(file.path);
    else conflicts.push(file.path);
  }
  const outcome = { digest, applied, present, conflicts };
  if (conflicts.length) return { state: 'conflict', written: false, ...outcome };
  if (!applied.length) return { state: 'unchanged', written: false, ...outcome };
  if (confirm === undefined) return { state: 'applied', written: false, ...outcome };
  const byPath = new Map(bundle.files.map(file => [file.path, file]));
  for (const path of applied) {
    const file = byPath.get(path), target = join(root, path);
    if (file.hash === null) { try { unlinkSync(target); } catch { /* already gone */ } continue; }
    mkdirSync(dirname(target), { recursive: true });
    const temp = `${target}.${process.pid}.aikido-tmp`;
    writeFileSync(temp, Buffer.from(file.content, 'base64'));
    renameSync(temp, target);
  }
  return { state: 'applied', written: true, ...outcome };
}

export const seedPartBudget = 512 * 1024;
const jsonSize = (value) => Buffer.byteLength(JSON.stringify(value));

/**
 * Sends this workstation's state for one task: manifest, server plan, then only the files that differ. Everything travels
 * in task-seed-part/1 parts of at most `budget` bytes of JSON, under the HTTP body limits whatever the project size; a
 * large file is cut on a multiple of 4 base64 characters and checked by the server once reassembled. The server keeps the
 * plan, so the deletions never travel back.
 */
export async function sendSeed(http, root, { budget = seedPartBudget } = {}) {
  const room = budget - 200;
  let upload;
  const send = async (part) => {
    const answer = await http('POST', '/agent/work/seed/parts', { ...(upload ? { upload } : {}), ...part });
    if (typeof answer?.upload !== 'string') throw new Error('Starting-state upload refused by the server.');
    upload = answer.upload;
  };
  let chunk = {}, used = 0;
  for (const [path, hash] of Object.entries(projectManifest(root))) {
    const cost = jsonSize(path) + jsonSize(hash) + 2;
    if (used && used + cost > room) { await send({ manifest: chunk }); chunk = {}; used = 0; }
    chunk[path] = hash; used += cost;
  }
  await send({ manifest: chunk });
  const plan = await http('POST', '/agent/work/seed/plan', { upload });
  let batch = [], batchSize = 0;
  const flush = async () => { if (batch.length) await send({ files: batch }); batch = []; batchSize = 0; };
  for (const path of plan.needed ?? []) {
    for (const file of seedContents(root, [path])) {
      const step = Math.max(4, Math.floor((room - jsonSize({ path: file.path, hash: file.hash, content: '', append: true })) / 4) * 4);
      for (let offset = 0; ; offset += step) {
        const piece = { path: file.path, hash: file.hash, content: file.content.slice(offset, offset + step), ...(offset ? { append: true } : {}) };
        const cost = jsonSize(piece) + 1;
        if (batchSize && batchSize + cost > room) await flush();
        batch.push(piece); batchSize += cost;
        if (file.content.length <= offset + step) break;
      }
    }
  }
  await flush();
  const saved = await http('POST', '/agent/work/seed', { upload });
  return { seedId: saved.seedId, files: saved.files, deleted: saved.deleted };
}
