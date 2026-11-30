#!/usr/bin/env node
// copied-rules/1 — T4 lint: finds core-rule passages copied into commands, agents and skills.
// A passage is a run of >= WINDOW consecutive normalized words shared with a core file.
// Prompts should link to the core rule instead of restating it.
//   node copied-rules.mjs [--root .] [--window 12] [--fail]
import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CORE = ['.aikido/hard_points/ai-kido.md', '.aikido/hard_points/ai-kido_details.md', '.aikido/hard_points/ai-kido-light.md', 'AGENTS.md'];
const PROMPT_DIRS = ['.aikido/hard_points/commands', '.aikido/hard_points/agents', '.aikido/hard_points/system'];

export const words = text => text.toLowerCase().replace(/`[^`]*`/g, ' ').replace(/https?:\S+/g, ' ')
  .normalize('NFKD').replace(/[̀-ͯ]/g, '').match(/[a-z0-9]+/g) ?? [];

export function shingles(list, window) {
  const set = new Set();
  for (let index = 0; index + window <= list.length; index += 1) set.add(list.slice(index, index + window).join(' '));
  return set;
}

// Returns merged copied runs as { words, excerpt } for one prompt against the core shingle set.
export function copiedRuns(text, core, window) {
  const list = words(text);
  const runs = [];
  let start = -1, end = -1;
  for (let index = 0; index + window <= list.length; index += 1) {
    if (!core.has(list.slice(index, index + window).join(' '))) continue;
    if (start >= 0 && index <= end) end = index + window;
    else { if (start >= 0) runs.push([start, end]); start = index; end = index + window; }
  }
  if (start >= 0) runs.push([start, end]);
  return runs.map(([from, to]) => ({ words: to - from, excerpt: list.slice(from, Math.min(to, from + 16)).join(' ') }));
}

function markdownFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : markdownFiles(path);
    return entry.name.endsWith('.md') ? [path] : [];
  });
}

export function lint(root, window = 12) {
  const core = new Set();
  for (const path of CORE) {
    try { for (const item of shingles(words(readFileSync(join(root, path), 'utf8')), window)) core.add(item); } catch {}
  }
  const findings = [];
  for (const dir of PROMPT_DIRS) {
    try { statSync(join(root, dir)); } catch { continue; }
    for (const file of markdownFiles(join(root, dir))) {
      const path = relative(root, file);
      if (CORE.includes(path) || path.includes('/plans/')) continue;
      const runs = copiedRuns(readFileSync(file, 'utf8'), core, window);
      if (runs.length) findings.push({ path, copiedWords: runs.reduce((sum, run) => sum + run.words, 0), runs: runs.slice(0, 3) });
    }
  }
  findings.sort((a, b) => b.copiedWords - a.copiedWords || a.path.localeCompare(b.path));
  return { schemaVersion: 'aikido-copied-rules/1', window, core: CORE, files: findings.length,
    copiedWords: findings.reduce((sum, item) => sum + item.copiedWords, 0), findings };
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const arg = (name, fallback) => { const index = argv.indexOf(name); return index >= 0 ? argv[index + 1] : fallback; };
  try {
    const report = lint(realpathSync(resolve(arg('--root', '.'))), Number(arg('--window', 12)));
    process.stdout.write(`${JSON.stringify(report)}\n`);
    if (argv.includes('--fail') && report.files) process.exitCode = 2;
  } catch (error) { process.stderr.write(`copied-rules: ${error.message}\n`); process.exitCode = 1; }
}
