#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, realpathSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDistribution } from './build.mjs';
import { assertVersions } from './version-sync.mjs';
import { DIRECTORY_PLUGIN, validatePackage } from '../lib/package.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SOURCE_PATHS = ['.aikido/hard_points', 'LICENSE', 'TRADEMARK.md', 'distribution'];
const VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function listFiles(root, directory = root) {
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => !(directory === root && entry.name === '.git'))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((entry) => {
      const absolute = join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`Symbolic link in release tree: ${absolute}`);
      if (entry.isDirectory()) return listFiles(root, absolute);
      return entry.isFile() ? [relative(root, absolute).split(sep).join('/')] : [];
    });
}

function digestTree(root) {
  return listFiles(root).map((path) => {
    const contents = readFileSync(join(root, path));
    return { path, size: contents.length, sha256: sha256(contents) };
  });
}

export function releaseTag(version) {
  return `aikido-dist-v${version}`;
}

export function assertReleaseSource(revision, { repo = REPO } = {}) {
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
  if (head !== revision) throw new Error(`Release revision ${revision} does not match checked-out HEAD ${head}`);
  const dirty = execFileSync('git', ['status', '--porcelain', '--', ...SOURCE_PATHS], { cwd: repo, encoding: 'utf8' });
  if (dirty.trim()) throw new Error(`Release sources differ from ${revision}:\n${dirty.trimEnd()}`);
  // git status ignores line-ending conversions (core.autocrlf); the build reads raw bytes.
  const indexed = execFileSync('git', ['ls-files', '-s', '-z', '--', ...SOURCE_PATHS], { cwd: repo, encoding: 'utf8' })
    .split('\0').filter(Boolean).map((line) => {
      const [meta, path] = line.split('\t');
      return { path, blob: meta.split(' ')[1], mode: meta.split(' ')[0] };
    }).filter(({ mode }) => mode !== '160000');
  const hashes = execFileSync('git', ['hash-object', '--no-filters', '--stdin-paths'], {
    cwd: repo, encoding: 'utf8', input: `${indexed.map(({ path }) => path).join('\n')}\n`,
  }).trim().split('\n');
  const converted = indexed.filter(({ blob }, i) => blob !== hashes[i]).map(({ path }) => path);
  if (converted.length) {
    throw new Error(`Working tree bytes differ from ${revision} (line-ending conversion?); restore them from Git:\n${converted.join('\n')}`);
  }
}

function rootMarketplace(version) {
  return `${JSON.stringify({
    name: 'aikido',
    owner: { name: 'AI-KIDO Team' },
    description: 'AI-KIDO plugin and project bootstrap tools',
    plugins: [{
      name: 'aikido',
      source: './claude-code',
      version,
      description: 'AI-KIDO — AI Memory Bank Construction Method by Meta harness',
      author: { name: 'AI-KIDO Team', url: 'https://github.com/lcalmejane/aikido' },
    }],
  }, null, 2)}\n`;
}

function releaseReadme(version, hosts) {
  return `# AI-KIDO distribution ${version}\n\n`
    + `Choose the package for your assistant, then follow the installation guide in `
    + `[\`host-integrations.md\`](host-integrations.md). Each package is in its own directory:\n\n`
    + hosts.map((host) => `- \`${host}/\``).join('\n')
    + `\n\nClaude Code users can install the \`aikido\` marketplace plugin from this release. `
    + `Other assistants use the matching package directory. The package README contains `
    + `assistant-specific setup instructions where provided.\n`;
}

export function prepareRelease({ outDir, sourceRevision, version, checkSource = true }) {
  if (!/^[0-9a-f]{40}$/.test(sourceRevision ?? '')) throw new Error('A release requires a full lowercase 40-character source SHA');
  if (!VERSION.test(version ?? '')) throw new Error('A release requires a semantic version x.y.z[-prerelease]');
  if (checkSource) {
    assertVersions();
    assertReleaseSource(sourceRevision);
  }

  const outputRoot = resolve(outDir);
  const report = buildDistribution({ outDir: outputRoot, sourceRevision, version });
  const replay = mkdtempSync(join(tmpdir(), 'aikido-release-replay-'));
  try {
    buildDistribution({ outDir: replay, sourceRevision, version });
    if (JSON.stringify(digestTree(outputRoot)) !== JSON.stringify(digestTree(replay))) {
      throw new Error('Distribution build is not deterministic for the same source and version');
    }
  } finally {
    rmSync(replay, { recursive: true, force: true });
  }

  const hosts = report.hosts.filter((host) => host.generated).map((host) => host.host);
  for (const host of hosts) validatePackage(join(outputRoot, host));
  if (!hosts.includes('claude-code')) throw new Error('A release must include the claude-code package');

  writeFileSync(
    join(outputRoot, 'host-integrations.md'),
    readFileSync(join(REPO, 'distribution/docs/host-integrations.md')),
  );
  writeFileSync(join(outputRoot, 'README.md'), releaseReadme(version, hosts));
  // Keep published bytes identical to release-manifest.json whatever the clone's line-ending settings.
  writeFileSync(join(outputRoot, '.gitattributes'), '* -text\n');
  mkdirSync(join(outputRoot, '.claude-plugin'));
  writeFileSync(join(outputRoot, '.claude-plugin', 'marketplace.json'), rootMarketplace(version), { flag: 'wx' });
  const manifest = {
    schemaVersion: 1,
    name: 'aikido',
    version,
    tag: releaseTag(version),
    source: { repository: 'github:lcalmejane/aikido', commit: sourceRevision },
    hosts: report.hosts.map(({ host, status, generated }) => ({ host, status, generated })),
    files: digestTree(outputRoot),
  };
  writeFileSync(join(outputRoot, 'release-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

// Limits of the Claude plugin directory: beyond them a reviewer holds the version or the portal refuses it.
export const DIRECTORY_LIMITS = { files: 512, bytes: 256 * 1024 };

export function verifyClaudeDirectory(directory) {
  const root = resolve(directory);
  validatePackage(root);
  const pkg = JSON.parse(readFileSync(join(root, 'package-manifest.json'), 'utf8'));
  const errors = [];
  if (pkg.pluginName !== DIRECTORY_PLUGIN) errors.push(`plugin name must be ${DIRECTORY_PLUGIN}`);
  const files = digestTree(root);
  if (files.length > DIRECTORY_LIMITS.files) errors.push(`${files.length} files, over ${DIRECTORY_LIMITS.files}`);
  for (const { path, size } of files) {
    if (!path.endsWith('.png') && size >= DIRECTORY_LIMITS.bytes) errors.push(`${path}: ${size} bytes, over 256 KiB`);
    if (/(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini|\.gitattributes|\.npmrc)$/.test(path)) errors.push(`forbidden file: ${path}`);
    if (path.endsWith('.md') && /\/aikido:[a-z]|aikido@aikido/.test(readFileSync(join(root, path), 'utf8'))) {
      errors.push(`command named after the marketplace plugin: ${path}`);
    }
  }
  if (errors.length) throw new Error(`Claude directory plugin refused:\n${errors.join('\n')}`);
  return { plugin: pkg.pluginName, version: pkg.version, commit: pkg.sourceRevision, files: files.length };
}

// The plugin alone, for the `claude-directory` branch that the Claude directory follows. It never joins `dist`.
export function prepareClaudeDirectory({ outDir, sourceRevision, version, checkSource = true }) {
  if (!/^[0-9a-f]{40}$/.test(sourceRevision ?? '')) throw new Error('A release requires a full lowercase 40-character source SHA');
  if (!VERSION.test(version ?? '')) throw new Error('A release requires a semantic version x.y.z[-prerelease]');
  if (checkSource) {
    assertVersions();
    assertReleaseSource(sourceRevision);
  }
  buildDistribution({ outDir, sourceRevision, version, pluginName: DIRECTORY_PLUGIN });
  return verifyClaudeDirectory(outDir);
}

export function verifyRelease(releaseDir) {
  const root = resolve(releaseDir);
  const manifest = JSON.parse(readFileSync(join(root, 'release-manifest.json'), 'utf8'));
  if (manifest.schemaVersion !== 1 || manifest.tag !== releaseTag(manifest.version)) {
    throw new Error('Invalid release manifest header');
  }
  const expected = new Map(manifest.files.map((file) => [file.path, file]));
  const actual = digestTree(root).filter((file) => file.path !== 'release-manifest.json');
  const errors = [];
  for (const file of actual) {
    const record = expected.get(file.path);
    if (!record) errors.push(`unexpected file: ${file.path}`);
    else if (record.sha256 !== file.sha256 || record.size !== file.size) errors.push(`modified file: ${file.path}`);
    expected.delete(file.path);
  }
  for (const path of expected.keys()) errors.push(`missing file: ${path}`);
  for (const { host, generated } of manifest.hosts) {
    if (generated) validatePackage(join(root, host));
  }
  if (errors.length) throw new Error(`Release verification failed:\n${errors.join('\n')}`);
  return { version: manifest.version, tag: manifest.tag, commit: manifest.source.commit, files: actual.length };
}

function parseArgs(argv) {
  const parsed = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (!['--out', '--revision', '--version', '--verify', '--claude-directory'].includes(key) || !argv[i + 1]) {
      throw new Error('Usage: prepare-release.mjs --out <dir> --revision <sha> --version <x.y.z> | --claude-directory <dir> --revision <sha> --version <x.y.z> | --verify <dir>');
    }
    if (Object.hasOwn(parsed, key)) throw new Error(`Duplicate argument: ${key}`);
    parsed[key] = argv[i + 1];
    i += 1;
  }
  return parsed;
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const result = options['--verify']
      ? verifyRelease(options['--verify'])
      : options['--claude-directory']
      ? prepareClaudeDirectory({ outDir: options['--claude-directory'], sourceRevision: options['--revision'], version: options['--version'] })
      : (() => {
        if (!options['--out']) throw new Error('--out is required');
        const out = resolve(options['--out']);
        if (existsSync(out) && (!lstatSync(out).isDirectory() || readdirSync(out).length)) {
          throw new Error('Output directory must be new or empty');
        }
        const manifest = prepareRelease({ outDir: out, sourceRevision: options['--revision'], version: options['--version'] });
        return { version: manifest.version, tag: manifest.tag, commit: manifest.source.commit, files: manifest.files.length };
      })();
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`Release preparation failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}
