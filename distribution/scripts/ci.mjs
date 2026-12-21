import { execFileSync, spawnSync } from 'node:child_process';
import {
  appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, realpathSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertVersions } from './version-sync.mjs';
import { buildDistribution } from './build.mjs';
import { applyBootstrap, planBootstrap } from '../lib/bootstrap-plan.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
function execute(program, args, options = {}) {
  const result = spawnSync(program, args, { cwd: root, stdio: 'inherit', ...options, shell: false });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${program} failed (${result.status ?? result.signal})`);
}
function tests(directories, select = () => true) {
  return directories.flatMap(directory => readdirSync(join(root, directory))
    .filter(name => name.endsWith('.test.mjs') && select(name))
    .sort().map(name => `${directory}/${name}`));
}
function version() {
  const value = process.env.VERSION;
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(value ?? '')) throw new Error('Invalid release version');
  return value;
}
function temp(name) {
  if (!process.env.RUNNER_TEMP) throw new Error('RUNNER_TEMP is required');
  return join(resolve(process.env.RUNNER_TEMP), name);
}
function remoteExists(kind, ref) {
  const result = spawnSync('git', ['ls-remote', '--exit-code', kind, 'origin', ref], {
    cwd: root, encoding: 'utf8', shell: false,
  });
  if (result.error) throw result.error;
  if (result.status === 0) return true;
  if (result.status === 2) return false;
  throw new Error(`Git remote lookup failed (${result.status}): ${result.stderr}`);
}
function prepare(publish) {
  const out = temp('aikido-dist');
  const revision = publish ? process.env.GITHUB_SHA
    : execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  if (!/^[a-f0-9]{40}$/.test(revision ?? '')) throw new Error('A full source revision is required');
  const releaseVersion = publish ? version() : `1.6.0-ci.${process.env.GITHUB_RUN_NUMBER}`;
  if (!publish && !/^\d+$/.test(process.env.GITHUB_RUN_NUMBER ?? '')) throw new Error('GITHUB_RUN_NUMBER is required');
  execute(process.execPath, ['distribution/scripts/prepare-release.mjs', '--out', out, '--revision', revision, '--version', releaseVersion]);
  execute(process.execPath, ['distribution/scripts/prepare-release.mjs', '--verify', out]);
  execute(process.execPath, ['distribution/scripts/prepare-release.mjs', '--claude-directory', temp('aikido-claude-directory'),
    '--revision', revision, '--version', releaseVersion]);
}
const identity = tree => ['-c', 'user.name=github-actions[bot]',
  '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', '-C', tree];
// Replaces the whole content of a generated branch with a prepared tree, in one local commit.
function commitBranch(branch, source, message) {
  const tree = temp(`${branch}-worktree`);
  if (existsSync(tree)) throw new Error('Refusing an existing distribution worktree');
  const entries = readdirSync(source);
  if (entries.includes('.git')) throw new Error('Generated distribution must not contain Git state');
  if (remoteExists('--heads', branch)) {
    execute('git', ['fetch', '--no-tags', 'origin', branch]);
    execute('git', ['worktree', 'add', '-B', branch, tree, `origin/${branch}`]);
  } else execute('git', ['worktree', 'add', '--orphan', '-b', branch, tree]);
  execute('git', ['-C', tree, 'rm', '-rq', '--ignore-unmatch', '.']);
  for (const entry of entries) {
    cpSync(join(source, entry), join(tree, entry), { recursive: true, force: false, errorOnExist: true });
  }
  execute('git', [...identity(tree), 'add', '-A']);
  execute('git', [...identity(tree), 'commit', '-m',
    `${message}\n\nCo-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`]);
  return tree;
}
function publish() {
  const releaseVersion = version();
  const tag = `aikido-dist-v${releaseVersion}`;
  if (remoteExists('--tags', `refs/tags/${tag}`)) throw new Error('Published releases are immutable');
  const source = temp('aikido-dist');
  execute(process.execPath, ['distribution/scripts/prepare-release.mjs', '--verify', source]);
  const manifest = JSON.parse(readFileSync(join(source, 'release-manifest.json'), 'utf8'));
  const directory = temp('aikido-claude-directory');
  const plugin = JSON.parse(readFileSync(join(directory, 'package-manifest.json'), 'utf8'));
  if (manifest.version !== releaseVersion || manifest.source.commit !== process.env.GITHUB_SHA
    || plugin.version !== releaseVersion || plugin.sourceRevision !== process.env.GITHUB_SHA) {
    throw new Error('Prepared release does not match the requested version and source revision');
  }
  const tree = commitBranch('dist', source, `dist: aikido ${releaseVersion} from ${process.env.GITHUB_SHA}`);
  const branches = ['dist'];
  // The Claude directory follows this branch: a prerelease must not reach its users.
  if (!/-/.test(releaseVersion)) {
    commitBranch('claude-directory', directory, `claude-directory: ${plugin.pluginName} ${releaseVersion} from ${process.env.GITHUB_SHA}`);
    branches.push('claude-directory');
  }
  execute('git', [...identity(tree), 'tag', '-a', tag, '-m', `AI-KIDO distribution ${releaseVersion} from ${process.env.GITHUB_SHA}`]);
  execute('git', [...identity(tree), 'push', '--atomic', 'origin', ...branches, `refs/tags/${tag}`]);
  const commit = execFileSync('git', ['-C', tree, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Published ${tag} at ${commit}\n`);
}
function npmPackage() {
  return resolve(root, 'distribution/npm');
}
function npmCheck() {
  assertVersions();
  const manifest = JSON.parse(readFileSync(join(npmPackage(), 'package.json'), 'utf8'));
  if (manifest.version !== version()) throw new Error(`npm package version ${manifest.version} does not match ${version()}`);
  const probe = spawnSync('npm', ['view', `${manifest.name}@${manifest.version}`, 'version'], { cwd: root, encoding: 'utf8', shell: false });
  if (probe.error) throw probe.error;
  if (probe.status === 0 && probe.stdout.trim()) throw new Error('Published npm releases are immutable');
}
function npmPublish() {
  npmCheck();
  // prepack (run by npm) builds the host packages from the checked-out commit and refuses a dirty tree.
  const tag = /-/.test(version()) ? 'next' : 'latest';
  execute('npm', ['publish', '--provenance', '--access', 'public', '--tag', tag], { cwd: npmPackage() });
}

function reportBudgets() {
  const temporary = mkdtempSync(join(tmpdir(), 'aikido-ci-budget-'));
  try {
    const packages = join(temporary, 'packages');
    const projects = join(temporary, 'projects');
    mkdirSync(projects);
    const report = buildDistribution({ outDir: packages });
    for (const host of report.hosts.filter(item => item.generated)) {
      const root = join(projects, host.host);
      mkdirSync(root);
      const options = { root, packageRoot: join(packages, host.host), mode: 'STANDARD', projectName: 'Budget sample' };
      const plan = planBootstrap(options);
      applyBootstrap({ ...options, expectedPlanId: plan.planId });
    }
    execute(process.execPath, ['distribution/scripts/description-overlap.mjs',
      '--packages', packages, '--summary']);
    execute(process.execPath, ['.aikido/hard_points/system/optimize/token-budget.mjs',
      '--packages', packages, '--projects', projects, '--summary', '--check']);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

export function run(stage) {
  if (stage === 'tests') {
    assertVersions();
    execute(process.execPath, ['distribution/scripts/payload-manifest.mjs', '--check']);
    execute(process.execPath, ['--test', ...tests([
      'distribution/tests', '.aikido/hard_points/system/orchestrator',
      '.aikido/hard_points/system/skill-manage', '.aikido/hard_points/system/refactoring/scripts',
      '.aikido/hard_points/system/integration/scripts',
      '.aikido/hard_points/system/optimize', '.aikido/hard_points/system/analyse',
    ])]);
    reportBudgets();
  } else if (stage === 'compatibility') {
    execute(process.execPath, ['--test', ...tests(['distribution/tests'],
      name => /^(node-runtime|catalog|maj-|structure-|search-|plan-validation|web-download)/.test(name)
        && (process.platform !== 'win32' || name !== 'maj-backup.test.mjs'))]);
  } else if (stage === 'install-validator') {
    execute('npm', ['install', '--global', '--no-fund', '--no-audit', '@anthropic-ai/claude-code@2.1.310']);
  } else if (stage === 'check-tag') {
    if (remoteExists('--tags', `refs/tags/aikido-dist-v${version()}`)) throw new Error('Published releases are immutable');
  } else if (stage === 'npm-check') npmCheck();
  else if (stage === 'npm-publish') npmPublish();
  else if (stage === 'prepare-ci') prepare(false);
  else if (stage === 'prepare-publish') prepare(true);
  else if (stage === 'publish') publish();
  else throw new Error('Unknown CI stage');
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    if (process.argv.length !== 3) throw new Error('Usage: ci.mjs <stage>');
    run(process.argv[2]);
  } catch (error) {
    process.stderr.write(`CI: ${error.message}\n`);
    process.exitCode = 1;
  }
}
