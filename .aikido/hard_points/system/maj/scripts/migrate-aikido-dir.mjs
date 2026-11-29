#!/usr/bin/env node
// 1.6.0 migration: move a legacy `prompts/` knowledge base into `.aikido/` (which may already hold
// the installer state), then point links at the new directory. Nothing else reads `prompts/`.
// Usage: node migrate-aikido-dir.mjs <project-root> [--dry-run]  → one JSON object on stdout.
import { execFileSync } from 'node:child_process';
import { lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LEGACY_DIR = 'prompts';
export const AIKIDO_DIR = '.aikido';
// Host directories that keep their own `prompts/` name (Copilot prompt files, Codex prompts).
const LINK = /(?<!\.github\/|\.codex\/)(?<![A-Za-z0-9_.-])prompts\//g;
const HOST_FILES = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.roomodes', '.github/copilot-instructions.md'];
const HOST_DIRS = ['.claude', '.roo', '.kiro', '.github/agents', '.github/prompts', '.agents'];
const TEXT = /\.(md|mdc|json|ya?ml|txt|toml)$/i;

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

/** Plan (and unless dryRun, apply) the move of `prompts/` into `.aikido/`. */
export function migrateLegacyDir(rootPath, { dryRun = false } = {}) {
  const root = resolve(rootPath);
  const legacy = join(root, LEGACY_DIR);
  const target = join(root, AIKIDO_DIR);
  const legacyStat = stat(legacy);
  if (!legacyStat) return { status: 'none', moved: [], links: [] };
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
  for (const file of links) {
    const path = join(root, file);
    writeFileSync(path, rewriteLinks(readFileSync(path, 'utf8')));
  }
  return { status: 'migrated', moved, links };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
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
