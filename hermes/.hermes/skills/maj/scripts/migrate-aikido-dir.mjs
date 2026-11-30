#!/usr/bin/env node
import { createHash } from 'node:crypto';
// 1.6.0 migration: move a legacy `prompts/` knowledge base into `.aikido/` (which may already hold
// the installer state), then point links at the new directory. Nothing else reads `prompts/`.
// Usage: node migrate-aikido-dir.mjs <project-root> [--dry-run]  → one JSON object on stdout.
import { execFileSync } from 'node:child_process';
import {
  lstatSync, mkdirSync, readdirSync, realpathSync, readFileSync, renameSync, rmdirSync, writeFileSync, existsSync,
} from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LEGACY_DIR = 'prompts';
export const AIKIDO_DIR = '.aikido';
// Host directories that keep their own `prompts/` name (Copilot prompt files, Codex prompts).
const LINK = /(?<!\.github\/|\.codex\/)(?<![A-Za-z0-9_.-])prompts\//g;
const HOST_FILES = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.roomodes', '.github/copilot-instructions.md',
  'agents_list.md', 'commands_list.md', 'skills_list.md'];
const HOST_DIRS = ['.claude', '.roo', '.kiro', '.github/agents', '.github/prompts', '.github/skills', '.agents'];
const TEXT = /\.(md|mdc|json|ya?ml|txt|toml|cfg)$/i;

const stat = path => lstatSync(path, { throwIfNoEntry: false });

function gitTracked(root, path) {
  try {
    return execFileSync('git', ['ls-files', '--error-unmatch', '--', path], { cwd: root, stdio: 'pipe' }).length > 0;
  } catch { return false; }
}

function textFiles(root, dir, out = []) {
  const s = stat(join(root, dir));
  if (!s || s.isSymbolicLink() || !s.isDirectory()) return out;
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (path === `${AIKIDO_DIR}/state` || path === `${AIKIDO_DIR}/backups` || entry.name === '.git') continue;
      textFiles(root, path, out);
    } else if (entry.isFile() && TEXT.test(entry.name)) out.push(path);
  }
  return out;
}

export function rewriteLinks(text) {
  return text.replace(LINK, `${AIKIDO_DIR}/`).replace(/(?<![A-Za-z0-9_.-])@prompts\//g, `@${AIKIDO_DIR}/`);
}

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const movedPath = (path) => (path.startsWith(`${LEGACY_DIR}/`) ? `${AIKIDO_DIR}/${path.slice(LEGACY_DIR.length + 1)}` : path);
// Inverse of rewriteLinks, used only to prove (by hash) that a file's sole change is the migration's own.
const unrewriteLinks = (text) => text.replace(new RegExp(`(?<![A-Za-z0-9_.-])${AIKIDO_DIR.replace('.', '\\.')}/`, 'g'), `${LEGACY_DIR}/`)
  .replace(new RegExp(`(?<![A-Za-z0-9_.-])@${AIKIDO_DIR.replace('.', '\\.')}/`, 'g'), `@${LEGACY_DIR}/`);

// Managed wrapper blocks carry their own checksums (`aikido:content` and `aikido:metadata`). A checksum
// is refreshed only when the block, with the migration's link rewrite undone, matches it exactly:
// a real customization keeps its old checksum and stays reported as edited.
const CONTENT = /^(<!-- aikido:content sha256=|# aikido:content sha256=)([0-9a-f]{64})( -->)?\r?$/;
const METADATA = /^(<!-- aikido:metadata sha256=|# aikido:metadata sha256=)([0-9a-f]{64})( -->)?\r?$/;
const END = /^(<!-- aikido:end id=|# aikido:end id=)/;

function frontMatterText(text) {
  const match = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.exec(text);
  return match ? match[0].trimEnd() : null;
}

export function rehashManagedBlocks(text) {
  const lines = text.split('\n');
  let changed = 0;
  const fm = frontMatterText(text);
  for (let index = 0; index < lines.length; index += 1) {
    const meta = METADATA.exec(lines[index]);
    if (meta && fm !== null && sha256(fm) !== meta[2] && sha256(unrewriteLinks(fm)) === meta[2]) {
      lines[index] = `${meta[1]}${sha256(fm)}${meta[3] ?? ''}`;
      changed += 1;
      continue;
    }
    const content = CONTENT.exec(lines[index]);
    if (!content) continue;
    let end = index + 1;
    while (end < lines.length && !END.test(lines[end])) end += 1;
    if (end >= lines.length) continue;
    const body = lines.slice(index + 1, end).join('\n').trimEnd();
    if (sha256(body) !== content[2] && sha256(unrewriteLinks(body)) === content[2]) {
      lines[index] = `${content[1]}${sha256(body)}${content[3] ?? ''}`;
      changed += 1;
    }
  }
  return { text: lines.join('\n'), changed };
}

function rehashScope(root, files, dryRun) {
  let blocks = 0;
  const before = new Map();
  for (const file of files) {
    const bytes = readFileSync(join(root, file));
    const result = rehashManagedBlocks(bytes.toString('utf8'));
    if (!result.changed) continue;
    blocks += result.changed;
    before.set(file, bytes);
    if (!dryRun) writeFileSync(join(root, file), result.text);
  }
  return { blocks, before };
}

/** Hash of a managed instruction block, as the installer records it (distribution/lib/managed-blocks.mjs). */
function blockContentHash(text, id) {
  const lines = text.split(/\r?\n/);
  const at = (kind) => lines.findIndex(line => new RegExp(`^(?:<!-- |# )aikido:${kind} id=${id}(?![a-z0-9-])`).test(line.trim()));
  const [start, end] = [at('begin'), at('end')];
  return start < 0 || end < start ? null : sha256(lines.slice(start + 1, end).join('\n').replace(/\n+$/, ''));
}

/**
 * Align the installation lock with the migration: renamed paths, and new hashes for files whose
 * only change is the migration's link rewrite. `before` maps a new path to its pre-migration bytes;
 * without it (repair of an already migrated project) a hash is accepted only when undoing the
 * rewrite reproduces the locked bytes exactly. Other files keep their hash and stay local changes.
 */
export function realignLock(root, before = null, { dryRun = false } = {}) {
  const lockPath = join(root, AIKIDO_DIR, 'lock.json');
  if (!stat(lockPath)) return { renamed: 0, rehashed: 0 };
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  let renamed = 0;
  let rehashed = 0;
  for (const entry of lock.files ?? []) {
    const path = movedPath(entry.path);
    if (path !== entry.path) { entry.path = path; renamed += 1; }
    const current = stat(join(root, path))?.isFile() ? readFileSync(join(root, path)) : null;
    if (!current) continue;
    const currentHash = sha256(current);
    if (currentHash === entry.sha256) continue;
    const previous = before?.get(path) ?? Buffer.from(unrewriteLinks(current.toString('utf8')));
    const rewritten = rewriteLinks(previous.toString('utf8'));
    if (sha256(previous) === entry.sha256
      && (rewritten === current.toString('utf8') || rehashManagedBlocks(rewritten).text === current.toString('utf8'))) {
      entry.sha256 = currentHash;
      rehashed += 1;
    }
  }
  for (const block of lock.managedBlocks ?? []) {
    if (!/^[a-z0-9-]+$/.test(block.id ?? '') || !stat(join(root, block.path))?.isFile()) continue;
    const current = readFileSync(join(root, block.path), 'utf8');
    const currentHash = blockContentHash(current, block.id);
    if (!currentHash || currentHash === block.sha256) continue;
    const previous = before?.get(block.path)?.toString('utf8') ?? unrewriteLinks(current);
    if (blockContentHash(previous, block.id) === block.sha256 && blockContentHash(rewriteLinks(previous), block.id) === currentHash) {
      block.sha256 = currentHash;
      rehashed += 1;
    }
  }
  if (!dryRun && (renamed || rehashed)) writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);
  return { renamed, rehashed };
}

/** Plan (and unless dryRun, apply) the move of `prompts/` into `.aikido/`. */
export function migrateLegacyDir(rootPath, { dryRun = false } = {}) {
  const root = resolve(rootPath);
  const legacy = join(root, LEGACY_DIR);
  const target = join(root, AIKIDO_DIR);
  const legacyStat = stat(legacy);
  if (!legacyStat) {
    // Already migrated (or replayed): finish the link rewrite, then align the lock. Idempotent.
    const scope = [...HOST_FILES.filter(file => stat(join(root, file))?.isFile()),
      ...HOST_DIRS.flatMap(dir => textFiles(root, dir)), ...textFiles(root, AIKIDO_DIR)];
    // Method files come from the package (they may describe the legacy name on purpose): never rewritten here.
    const pending = scope.filter(file => !file.startsWith(`${AIKIDO_DIR}/hard_points/`)).filter(file => {
      const text = readFileSync(join(root, file), 'utf8');
      return rewriteLinks(text) !== text;
    });
    const before = new Map();
    if (!dryRun) {
      for (const file of pending) {
        const bytes = readFileSync(join(root, file));
        before.set(file, bytes);
        writeFileSync(join(root, file), rewriteLinks(bytes.toString('utf8')));
      }
    }
    const managed = rehashScope(root, scope, dryRun);
    for (const [file, bytes] of managed.before) if (!before.has(file)) before.set(file, bytes);
    return { status: pending.length || managed.blocks ? (dryRun ? 'planned' : 'migrated') : 'none', moved: [], links: pending,
      managedBlocks: managed.blocks, lock: realignLock(root, dryRun ? null : before, { dryRun }) };
  }
  if (legacyStat.isSymbolicLink() || !legacyStat.isDirectory()) {
    throw new Error(`Legacy ${LEGACY_DIR}/ is not a plain directory: refusing to migrate`);
  }
  const targetStat = stat(target);
  if (targetStat && (targetStat.isSymbolicLink() || !targetStat.isDirectory())) {
    throw new Error(`${AIKIDO_DIR} exists and is not a plain directory`);
  }
  const entries = readdirSync(legacy).sort();
  const clashes = targetStat ? entries.filter(name => stat(join(target, name))) : [];
  if (clashes.length) throw new Error(`Name clash in ${AIKIDO_DIR}/: ${clashes.join(', ')} (nothing moved)`);
  const moved = entries.map(name => `${LEGACY_DIR}/${name} -> ${AIKIDO_DIR}/${name}`);
  const linkScope = [...HOST_FILES.filter(file => stat(join(root, file))?.isFile()),
    ...HOST_DIRS.flatMap(dir => textFiles(root, dir)), ...textFiles(root, LEGACY_DIR)];
  const links = linkScope.filter(file => {
    const text = readFileSync(join(root, file), 'utf8');
    return rewriteLinks(text) !== text;
  }).map(file => file.startsWith(`${LEGACY_DIR}/`) ? `${AIKIDO_DIR}/${file.slice(LEGACY_DIR.length + 1)}` : file);
  if (dryRun) return { status: 'planned', moved, links };

  mkdirSync(target, { recursive: true });
  for (const name of entries) {
    const from = join(legacy, name);
    const to = join(target, name);
    if (gitTracked(root, relative(root, from).split(sep).join('/'))) {
      execFileSync('git', ['mv', '--', relative(root, from), relative(root, to)], { cwd: root, stdio: 'pipe' });
    } else renameSync(from, to);
  }
  rmdirSync(legacy);
  const before = new Map();
  for (const file of links) {
    const path = join(root, file);
    const bytes = readFileSync(path);
    before.set(file, bytes);
    writeFileSync(path, rewriteLinks(bytes.toString('utf8')));
  }
  const managed = rehashScope(root, links, false);
  return { status: 'migrated', moved, links, managedBlocks: managed.blocks, lock: realignLock(root, before) };
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const root = args.find(arg => !arg.startsWith('--'));
  try {
    if (!root) throw new Error('Usage: migrate-aikido-dir.mjs <project-root> [--dry-run]');
    console.log(JSON.stringify(migrateLegacyDir(root, { dryRun: args.includes('--dry-run') })));
  } catch (error) {
    console.log(JSON.stringify({ status: 'error', error: error.message }));
    process.exitCode = 1;
  }
}
