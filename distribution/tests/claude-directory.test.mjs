import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { DIRECTORY_LIMITS, prepareClaudeDirectory, verifyClaudeDirectory } from '../scripts/prepare-release.mjs';
import { skipWithoutClaude } from './claude-validator.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const HEAD = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim();
const root = mkdtempSync(join(tmpdir(), 'aikido-claude-directory-'));
after(() => rmSync(root, { recursive: true, force: true }));
const plugin = join(root, 'plugin');
const summary = prepareClaudeDirectory({ outDir: plugin, sourceRevision: HEAD, version: '1.6.4', checkSource: false });
const files = readdirSync(plugin, { recursive: true, withFileTypes: true }).filter((entry) => !entry.isDirectory())
  .map((entry) => ({ entry, path: relative(plugin, join(entry.parentPath, entry.name)).replaceAll('\\', '/') }));
const read = (path) => readFileSync(join(plugin, path), 'utf8');
const markdownLinks = (text) => [...text.matchAll(/\]\(([^)\s]+)\)/g)].map(([, link]) => link)
  .filter((link) => !/^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(link)).map((link) => link.split('#')[0]);

test('the Claude directory plugin has its own name, no marketplace and stays inside the directory limits', () => {
  const manifest = JSON.parse(read('.claude-plugin/plugin.json'));
  assert.equal(manifest.author.name, 'DEDALE-SOFTWARE');
  assert.equal(manifest.icon, './.claude-plugin/icon.png');
  assert.equal(manifest.name, 'aikido-method');
  assert.equal(manifest.version, '1.6.4');
  assert.ok(!existsSync(join(plugin, '.claude-plugin/marketplace.json')));
  assert.equal(summary.files, files.length);
  assert.ok(files.length <= DIRECTORY_LIMITS.files - 50, `${files.length} files`);
  for (const { entry, path } of files) {
    assert.ok(entry.isFile(), `${path} is a regular file`);
    assert.ok(readFileSync(join(plugin, path)).length < DIRECTORY_LIMITS.bytes || path.endsWith('.png'), path);
    assert.doesNotMatch(path, /\.DS_Store|node_modules|\.test\.mjs$/);
  }
});

test('its commands and README use the directory name only', () => {
  for (const { path } of files.filter((file) => /^(commands|agents|skills)\/|^README\.md$/.test(file.path))) {
    assert.doesNotMatch(read(path), /\/aikido:|aikido@aikido/, path);
  }
  assert.match(read('commands/init-aikido.md'), /# \/aikido-method:init-aikido/);
  assert.match(read('README.md'), /\/aikido-method:init-aikido/);
});

test('its Skills link the payload, which holds every file they need', () => {
  const skills = files.map((file) => file.path).filter((path) => path.startsWith('skills/'));
  assert.ok(skills.every((path) => path.endsWith('/SKILL.md')));
  for (const path of skills) {
    const text = read(path);
    assert.doesNotMatch(text, /<skill-dir>|`_shared\//, path);
    for (const link of markdownLinks(text)) {
      const target = join(plugin, dirname(path), link);
      assert.ok(target.startsWith(plugin), `${path}: ${link} leaves the plugin`);
      assert.ok(existsSync(target), `${path}: ${link}`);
    }
  }
  for (const { path } of files.filter((file) => file.path.endsWith('.mjs'))) {
    for (const [, specifier] of read(path).matchAll(/^(?:import|export)\b[^;'"]*?from\s+['"](\.{1,2}\/[^'"$]+)['"]/gm)) {
      assert.ok(existsSync(join(plugin, dirname(path), specifier)), `${path}: ${specifier}`);
    }
  }
});

test('claude plugin validate accepts it', { skip: skipWithoutClaude() }, () => {
  const run = spawnSync('claude', ['plugin', 'validate', plugin], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test('it initializes a project, then /check-cli and an update recognize the installation', () => {
  const project = join(root, 'project');
  mkdirSync(project);
  const node = (script, ...args) => {
    const run = spawnSync(process.execPath, [join(plugin, 'scripts', script), '--root', project, ...args], { cwd: project, encoding: 'utf8' });
    assert.equal(run.status, 0, `${script}: ${run.stdout}${run.stderr}`);
    return JSON.parse(run.stdout);
  };
  const { planId } = node('bootstrap-plan.mjs', '--package', plugin, '--mode', 'STANDARD');
  assert.ok(!existsSync(join(project, '.aikido')));
  node('bootstrap-plan.mjs', '--package', plugin, '--mode', 'STANDARD', '--apply', '--confirm', planId);
  const lock = JSON.parse(readFileSync(join(project, '.aikido/lock.json'), 'utf8'));
  assert.equal(lock.aikido.version, '1.6.4');
  node('check-cli.mjs', '--host', 'claude-code', '--check');
  node('update-plan.mjs', '--package', plugin);
});

test('verification refuses a changed file', () => {
  writeFileSync(join(plugin, 'README.md'), read('README.md').replaceAll('aikido-method:', 'aikido:'));
  assert.throws(() => verifyClaudeDirectory(plugin), /hash mismatch: README\.md/);
});
