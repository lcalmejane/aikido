// AI-KIDO MAJ detection: read-only Node.js 24+ engine.
// Contract and deliberate safety differences: ../SKILL.md.
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

function canonicalRoot(file) {
  const path = resolve(file);
  for (const tree of ['.aikido', 'prompts']) {
    if (path.endsWith(`${sep}${tree}${sep}hard_points${sep}ai-kido.md`)) {
      return dirname(dirname(dirname(path)));
    }
  }
  return null;
}

function normalizeVersion(value) {
  return value.replaceAll('\u2011', '-').replace(/-(?:LLM|LIGHT)(?=\r?$)/i, '');
}

function installedVersion(root) {
  if (!root) return null;
  for (const name of ['lock.json', 'VERSION']) {
    const path = join(root, '.aikido', name);
    let data;
    try { data = readFileSync(path, 'utf8'); }
    catch (error) {
      if (error.code === 'ENOENT') continue;
      throw new Error(`❌ Unable to read ${path}: ${error.message}`);
    }
    let version;
    try {
      version = name === 'lock.json' ? JSON.parse(data).aikido?.version : data.trim();
    } catch (error) {
      throw new Error(`❌ Invalid version metadata in ${path}: ${error.message}`);
    }
    if (typeof version !== 'string' || !/^\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
      throw new Error(`❌ Invalid version metadata in ${path}`);
    }
    return normalizeVersion(version);
  }
  return null;
}

export function detectVersion(file = '.aikido/hard_points/ai-kido.md') {
  file ||= '.aikido/hard_points/ai-kido.md';
  const root = canonicalRoot(file);
  const installed = installedVersion(root);
  if (installed !== null) return installed;
  let stat;
  try {
    stat = statSync(file);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
      if (root && resolve(file).endsWith(`${sep}prompts${sep}hard_points${sep}ai-kido.md`)) {
        const alternative = join(root, '.aikido', 'hard_points', 'ai-kido.md');
        try {
          stat = statSync(alternative);
          file = alternative;
        } catch (alternativeError) {
          if (alternativeError.code !== 'ENOENT' && alternativeError.code !== 'ENOTDIR') {
            throw new Error(`❌ Unable to read ${alternative}: ${alternativeError.message}`);
          }
        }
      }
      if (!stat) throw new Error(`❌ File not found: ${file}`);
    } else {
      throw new Error(`❌ Unable to read ${file}: ${error.message}`);
    }
  }
  if (!stat.isFile()) throw new Error(`❌ File not found: ${file}`);
  let text;
  try {
    // Do not silently reinterpret corrupt/binary data as version metadata.
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(file));
    if (text.includes('\0')) throw new Error('NUL byte in version file');
  } catch (error) {
    throw new Error(`❌ Unable to read ${file}: ${error.message}`);
  }
  const line = text.split('\n').find((value) => value.startsWith('> **Version**:'));
  if (line === undefined) throw new Error(`❌ Version not detected in ${file}`);
  // Never fall back to exporting the header itself when the field is empty.
  // Preserve ASCII-space removal and tabs/CR for nonempty textual versions.
  const version = line.slice('> **Version**:'.length).split('|')[0].replace(/ /g, '');
  if (!version.trim()) throw new Error(`❌ Version not detected in ${file}`);
  return normalizeVersion(version);
}

export function main(args = process.argv.slice(2)) {
  if (Number(process.versions.node.split('.')[0]) < 24) {
    process.stderr.write('❌ MAJ detection requires Node.js 24 or newer\n');
    return 1;
  }
  try {
    process.stdout.write(`${detectVersion(args[0])}\n`);
    return 0;
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    return 1;
  }
}

// Resolve both paths: argv may retain symlink aliases canonicalized by Node.
// An import with absent/nonexistent argv[1] is not a CLI invocation.
function isMain() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}
if (isMain()) {
  process.exitCode = main();
}
