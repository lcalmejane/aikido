#!/usr/bin/env node
import { readdirSync, readFileSync, writeFileSync, existsSync, realpathSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isPrivateTaskStorePathWithin } from '../lib/lock.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

function splitLines(text) {
  const raw = text.split('\n');
  return {
    lines: raw.map(line => line.endsWith('\r') ? line.slice(0, -1) : line),
    join: lines => lines.map((line, index) => line + (raw[index].endsWith('\r') ? '\r' : '')).join('\n'),
  };
}

function markdownFiles(root, directory) {
  return readdirSync(directory, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap(entry => {
      const path = join(directory, entry.name);
      if (isPrivateTaskStorePathWithin(root, relative(root, path))) return [];
      if (entry.isSymbolicLink()) throw new Error(`Symbolic link in version scope: ${path}`);
      if (entry.isDirectory()) return markdownFiles(root, path);
      return entry.isFile() && entry.name.endsWith('.md') ? [path] : [];
    });
}

export function updateSkillSource(text, version) {
  const { lines, join: joinLines } = splitLines(text);
  if (lines[0] !== '---') return text;
  let metadata = false;
  for (let index = 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (line === '---') break;
    if (/^\S/.test(line)) metadata = /^metadata:\s*$/.test(line);
    if (!metadata || !/^  source:/.test(line)) continue;
    const match = /^  source:\s*("(?:[^"\\]|\\.)*")\s*$/.exec(line);
    if (!match) throw new Error('Unsupported metadata.source format; expected a JSON-quoted string');
    let value = JSON.parse(match[1]);
    if (!/\bAI-KIDO\b/i.test(value)) continue;
    const versionPattern = /(^|[\s(])v?\d+\.\d+(?:\.\d+)?(?:[-\u2011][\w.-]+)?(?=$|[\s)+])/g;
    let found = false;
    value = value.replace(versionPattern, (_, prefix) => {
      found = true;
      return `${prefix}${version}`;
    });
    if (!found) value += ` (AI-KIDO ${version})`;
    lines[index] = `  source: ${JSON.stringify(value)}`;
  }
  return joinLines(lines);
}

export function updateCatalog(text, version) {
  const catalog = JSON.parse(text);
  if (catalog.version !== undefined && typeof catalog.version !== 'string') {
    throw new Error('Catalog version must be a string');
  }
  if (catalog.version === version) return text;
  let updated;
  if (catalog.version === undefined) {
    updated = text.replace(/^(  "schemaVersion":\s*1,)(\r?\n)/m, `$1$2  "version": "${version}",$2`);
  } else {
    updated = text.replace(/^(  "version":\s*)"(?:[^"\\]|\\.)*"/m, `$1"${version}"`);
  }
  if (updated === text || JSON.parse(updated).version !== version) {
    throw new Error('Cannot update catalog version without changing its layout');
  }
  return updated;
}

// Only a document's introductory metadata is stamped, never examples in its body.
export function updateHeader(text, version, { skill = false } = {}) {
  const { lines, join: joinLines } = splitLines(text);
  let frontmatter = lines[0] === '---';
  let title = false;
  let section = '';
  let inFence = false;
  let metadataFinished = false;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (frontmatter) {
      if (index > 0 && line === '---') frontmatter = false;
      continue;
    }
    if (/^\s*(`{3,}|~{3,})/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence && !(skill && section === 'metadata')) continue;
    if (/^#\s/.test(line)) {
      if (title) break;
      title = true;
      continue;
    }
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading && !inFence) {
      if (section === 'metadata' || section === 'métadonnées') metadataFinished = true;
      section = heading[1].toLowerCase();
      if (section !== 'description' && section !== 'metadata' && section !== 'métadonnées') break;
      continue;
    }
    if (!title) continue;
    if (!section) {
      const match = /^((?:>\s*)?(?:\*\*)?Version(?:\*\*)?\s*:\s*)([^|\r\n]+?)(\s*)(\|.*)?$/.exec(line);
      if (!match) continue;
      const mode = /(?:-|\u2011)(LLM|LIGHT)$/i.exec(match[2])?.[1];
      const rest = match[4] ?? '';
      if (mode && /\|\s*\*\*Mode\*\*:/.test(rest)) {
        throw new Error('Version header contains both a mode suffix and a mode field');
      }
      lines[index] = `${match[1]}${version}${mode ? ` | **Mode**: ${mode.toUpperCase()}` : ''}${match[3]}${rest}`;
    } else if (skill && !metadataFinished && (section === 'metadata' || section === 'métadonnées')) {
      lines[index] = line
        .replace(/^(- \*\*Version\*\*:\s*)\S+(\s*)$/, `$1${version}$2`)
        .replace(/^(\|\s*\*\*Version\*\*\s*\|\s*)\S+(\s*\|.*)$/, `$1${version}$2`)
        .replace(/^(version:\s*["']?)[^"'\s]+(["']?\s*)$/, `$1${version}$2`);
    }
  }
  return joinLines(lines);
}

export function versionSync({ root = ROOT, write = false } = {}) {
  root = resolve(root);
  const manifest = JSON.parse(readFileSync(join(root, 'distribution/npm/package.json'), 'utf8'));
  if (!VERSION.test(manifest.version ?? '') || !VERSION.test(manifest.formatVersion ?? '')) {
    throw new Error('package.json must define semantic version and formatVersion');
  }
  const files = [
    join(root, 'AGENTS.md'),
    ...markdownFiles(root, join(root, '.aikido/hard_points')),
    ...markdownFiles(root, join(root, 'distribution/templates')),
  ];
  const changes = [];
  for (const path of files) {
    const text = readFileSync(path, 'utf8');
    const skill = basename(path) === 'SKILL.md';
    const header = updateHeader(text, manifest.version, { skill });
    const updated = skill ? updateSkillSource(header, manifest.version) : header;
    if (updated === text) continue;
    changes.push({ path: relative(root, path), updated });
  }
  const catalogPath = join(root, 'distribution/catalog.json');
  const catalog = readFileSync(catalogPath, 'utf8');
  const updatedCatalog = updateCatalog(catalog, manifest.version);
  if (updatedCatalog !== catalog) changes.push({ path: relative(root, catalogPath), updated: updatedCatalog });
  if (write) for (const change of changes) writeFileSync(join(root, change.path), change.updated);
  return { version: manifest.version, formatVersion: manifest.formatVersion, changed: changes.map(change => change.path) };
}

export function assertVersions(root = ROOT) {
  const report = versionSync({ root });
  if (report.changed.length) {
    throw new Error(`Version synchronization required: ${report.changed.join(', ')}`);
  }
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    if (process.argv.length !== 3 || !['--check', '--write'].includes(process.argv[2])) {
      throw new Error('Usage: version-sync.mjs --check|--write');
    }
    const write = process.argv[2] === '--write';
    const report = versionSync({ write });
    process.stdout.write(`${JSON.stringify(report)}\n`);
    if (!write && report.changed.length) process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`version-sync: ${error.message}\n`);
    process.exitCode = 1;
  }
}
