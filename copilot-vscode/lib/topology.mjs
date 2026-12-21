#!/usr/bin/env node
// Freshness of the facts prepared once, without a model: the project topology of tools.md and the settings page.
// Usage: node freshness.mjs [project-root] [--write]
//   prints { topology: { changed, written }, settings: [{ page, checked, stale: [{ line, setting, files }] }] }
//   --write rewrites the topology block of tools.md when the shape changed; it never edits the settings page.
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Hidden first-level entries (host and tool settings) and the files AI-KIDO writes are left out: the topology describes the
// project, and must not change when AI-KIDO or a host writes its own files.
const OWN = new Set(['tools.md', 'LICENSE', 'TRADEMARK.md', 'AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'agents_list.md', 'commands_list.md', 'skills_list.md']);
const SKIP_DIRS = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', 'target', 'dist', 'build']);
const LANGUAGES = {
  ts: 'TypeScript', tsx: 'TypeScript', mts: 'TypeScript', cts: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript',
  cjs: 'JavaScript', py: 'Python', rs: 'Rust', go: 'Go', java: 'Java', kt: 'Kotlin', kts: 'Kotlin', cs: 'C#', php: 'PHP', rb: 'Ruby',
  c: 'C', h: 'C', cpp: 'C++', cc: 'C++', hpp: 'C++', swift: 'Swift', scala: 'Scala', sql: 'SQL', sh: 'Shell', vue: 'Vue',
  svelte: 'Svelte', cob: 'COBOL', cbl: 'COBOL', abap: 'ABAP', md: 'Markdown',
};
const MANIFESTS = {
  'package.json': 'npm', 'Cargo.toml': 'Cargo', 'pyproject.toml': 'Python', 'setup.py': 'Python', 'go.mod': 'Go',
  'pom.xml': 'Maven', 'build.gradle': 'Gradle', 'build.gradle.kts': 'Gradle', 'composer.json': 'Composer', 'Gemfile': 'Ruby',
};
const TOOLS = 'tools.md';
const BEGIN = '<!-- aikido:begin id=topology - managed by AI-KIDO, edit outside this block -->';
const END = '<!-- aikido:end id=topology -->';
// The settings page carries this line, written by /init-aikido and moved by whoever re-checks the page.
const CHECKED = /^>?\s*\*\*Checked at commit\*\*:\s*`?([0-9a-f]{7,40})`?/m;

const git = (root, ...args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 1 << 30 });

function listFiles(root) {
  const r = git(root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z');
  if (r.status === 0) return r.stdout.split('\0').filter(Boolean);
  const files = [];
  const walk = (dir, prefix) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) walk(join(dir, entry.name), `${prefix}${entry.name}/`); }
      else if (entry.isFile()) files.push(`${prefix}${entry.name}`);
    }
  };
  walk(root, '');
  return files;
}

/** Shape of the project: files, languages, first-level folders and declared packages. Rounded so it changes only with the shape. */
export function projectTopology(root) {
  const files = listFiles(resolve(root)).filter((path) => { const first = path.split('/')[0]; return !first.startsWith('.') && !OWN.has(first); });
  const round = (n) => (n < 100 ? n : Number(n.toPrecision(2)));
  const languages = {}, folders = {}, packages = [];
  for (const path of files) {
    const parts = path.split('/'), name = parts.at(-1), language = LANGUAGES[name.includes('.') ? name.split('.').pop().toLowerCase() : ''];
    if (language) languages[language] = (languages[language] ?? 0) + 1;
    if (parts.length > 1) folders[parts[0]] = (folders[parts[0]] ?? 0) + 1;
    if (MANIFESTS[name] && !parts.includes('node_modules')) packages.push(`${MANIFESTS[name]} \`${parts.slice(0, -1).join('/') || '.'}\``);
  }
  const share = Object.entries(languages).sort((a, b) => b[1] - a[1]).map(([name, n]) => [name, Math.round((100 * n) / files.length)]).filter(([, p]) => p >= 1);
  return {
    files: round(files.length), size: files.length < 200 ? 'small' : files.length < 2000 ? 'medium' : 'large',
    languages: share, folders: Object.entries(folders).sort((a, b) => b[1] - a[1]).map(([name, n]) => [name, round(n)]), packages: packages.sort(),
  };
}

export const topologySection = ({ files, size, languages, folders, packages }) => `## Project topology

Computed by AI-KIDO without a model. Read it to set the scope of a task instead of exploring the folders.

- **Size**: ${size}, about ${files} files (without the files of AI-KIDO and of the hosts)
- **Languages**: ${languages.map(([name, p]) => `${name} ${p} %`).join(', ') || 'none recognized'}
- **First-level folders**: ${folders.map(([name, n]) => `\`${name}/\` (${n})`).join(', ') || 'none'}
- **Packages**: ${packages.join(', ') || 'none declared'}`;

/** Rewrites the topology block of an existing tools.md when the shape changed. tools.md without the block is left alone. */
export function refreshTopology(root, { write = false } = {}) {
  const path = join(resolve(root), TOOLS);
  const info = lstatSync(path, { throwIfNoEntry: false });
  if (!info?.isFile()) return { changed: false, written: false, reason: 'no tools.md' };
  const text = readFileSync(path, 'utf8'), eol = text.includes('\r\n') ? '\r\n' : '\n', lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === BEGIN), end = lines.findIndex((l) => l.trim() === END);
  if (start < 0 || end < start) return { changed: false, written: false, reason: 'no topology block' };
  const next = [...lines.slice(0, start + 1), ...topologySection(projectTopology(root)).split('\n'), ...lines.slice(end)].join(eol);
  const changed = next !== text;
  if (changed && write) writeFileSync(path, next);
  return { changed, written: changed && write };
}

function markdownFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && e.name.endsWith('.md'))
    .map((e) => join(e.parentPath ?? e.path, e.name));
}

/** Lines of each settings page whose cited files changed since the page was checked (commits and working tree). */
export function staleSettings(root) {
  root = resolve(root);
  const pages = [];
  for (const file of markdownFiles(join(root, '.aikido', 'gen'))) {
    const text = readFileSync(file, 'utf8'), checked = CHECKED.exec(text)?.[1];
    if (!checked) continue;
    const page = file.slice(root.length + 1).split('\\').join('/');
    const since = git(root, 'diff', '--name-only', checked, '--');
    if (since.status !== 0) { pages.push({ page, checked, error: 'commit not found: re-check the whole page' }); continue; }
    const changed = new Set(since.stdout.split('\n').filter(Boolean));
    for (const f of git(root, 'ls-files', '--others', '--exclude-standard').stdout.split('\n')) if (f) changed.add(f);
    const stale = [];
    text.split(/\r?\n/).forEach((line, i) => {
      if (!line.startsWith('|')) return;
      const files = [...line.matchAll(/`([^`\s]+)`/g)].map((m) => m[1].replace(/[:#].*$/, '')).filter((p) => changed.has(p));
      if (files.length) stale.push({ line: i + 1, setting: line.split('|')[1].trim(), files: [...new Set(files)] });
    });
    pages.push({ page, checked, stale });
  }
  return pages;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2), root = args.find((a) => !a.startsWith('--')) ?? '.';
  console.log(JSON.stringify({ topology: refreshTopology(root, { write: args.includes('--write') }), settings: staleSettings(root) }, null, 2));
}
