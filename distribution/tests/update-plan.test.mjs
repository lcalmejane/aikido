import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildDistribution } from '../scripts/build.mjs';
import { applyBootstrap, planBootstrap } from '../lib/bootstrap-plan.mjs';
import {
  applyUpdate, planMigration, planUninstall, planUpdate, restoreUpdateBackup,
} from '../lib/update-plan.mjs';

let workspace;
let basePackage;
let nextPackage;
let adapterBasePackage;
let adapterNextPackage;
let antigravityBasePackage;
let blockUpdatePackage;
let updateCli;

before(() => {
  workspace = mkdtempSync(join(tmpdir(), 'aikido-update-tests-'));
  const baseOutput = buildPackages('1.5.0-dev', 'base');
  const nextOutput = buildPackages('1.5.1-dev', 'next');
  const blockOutput = buildPackages('1.5.3-dev', 'block-update');
  basePackage = join(baseOutput, 'claude-code');
  updateCli = join(basePackage, 'scripts/update-plan.mjs');
  nextPackage = join(nextOutput, 'claude-code');
  adapterBasePackage = join(baseOutput, 'zoo-code');
  adapterNextPackage = join(nextOutput, 'zoo-code');
  antigravityBasePackage = join(baseOutput, 'antigravity');
  blockUpdatePackage = join(blockOutput, 'claude-code');
  mutatePayload(nextPackage, '.aikido/hard_points/ai-kido.md', (text) => `${text}\nUpstream update.\n`);
  mutatePackagedFile(
    blockUpdatePackage,
    'templates/instructions/agents-block.md',
    (text) => `${text}\n### Updated managed instructions\n`,
  );
});

after(() => {
  if (workspace) rmSync(workspace, { recursive: true, force: true });
});

function buildPackages(version, name) {
  const out = join(workspace, name);
  buildDistribution({ outDir: out, sourceRevision: 'uncommitted', version });
  return out;
}

function mutatePayload(packageRoot, target, change) {
  const manifestPath = join(packageRoot, 'package-manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const entry = manifest.payloadFiles.find((item) => item.target === target);
  assert.ok(entry, `missing package payload ${target}`);
  mutatePackagedFile(packageRoot, entry.packagePath, change);
}

function mutatePackagedFile(packageRoot, packagePath, change) {
  const manifestPath = join(packageRoot, 'package-manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const contentsPath = join(packageRoot, packagePath);
  const contents = Buffer.from(change(readFileSync(contentsPath, 'utf8')));
  writeFileSync(contentsPath, contents);
  const hash = createHash('sha256').update(contents).digest('hex');
  manifest.files.find((item) => item.path === packagePath).sha256 = hash;
  const payload = manifest.payloadFiles.find((item) => item.packagePath === packagePath);
  if (payload) payload.sha256 = hash;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}

function removeProjectFile(packageRoot, target) {
  const manifestPath = join(packageRoot, 'package-manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const index = manifest.projectFiles.findIndex((item) => item.target === target);
  assert.notEqual(index, -1, `missing package project file ${target}`);
  manifest.projectFiles.splice(index, 1);
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}

test('upgrading a package with old shell payload removes unmodified scripts, preserves customizations and restores', () => {
  const root = newProject();
  const oldPackage = join(workspace, 'legacy-shell-package');
  cpSync(basePackage, oldPackage, { recursive: true });
  const manifestPath = join(oldPackage, 'package-manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const names = ['ending-1-check-before-json.sh', 'ending-1-display-statistics.sh'];
  const targets = names.map(name => `.aikido/hard_points/system/maj/scripts/${name}`);
  const contents = Buffer.from('legacy non-Node entry point fixture\n');
  const sha256 = createHash('sha256').update(contents).digest('hex');
  for (const target of targets) {
    const packagePath = `payload/${target}`;
    writeFileSync(join(oldPackage, packagePath), contents);
    manifest.files.push({ path: packagePath, role: 'payload', sha256 });
    manifest.payloadFiles.push({ source: target, target, packagePath, origin: 'payload', policy: 'three-way', sha256 });
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  try {
    const installOptions = { root, packageRoot: oldPackage, mode: 'STANDARD', projectName: 'Legacy scripts' };
    const install = planBootstrap(installOptions);
    applyBootstrap({ ...installOptions, expectedPlanId: install.planId });
    const local = Buffer.from('# customized shell entry\n');
    writeFileSync(join(root, targets[1]), local);
    const options = { root, packageRoot: nextPackage };
    const update = planUpdate(options);
    assert.equal(update.ready, true, JSON.stringify(update.conflicts));
    assert.ok(update.files.some(item => item.target === targets[0] && item.action === 'delete'));
    assert.ok(update.files.some(item => item.target === targets[1] && item.action === 'keep-modified-orphan'));
    const result = applyUpdate({ ...options, expectedPlanId: update.planId });
    assert.equal(existsSync(join(root, targets[0])), false);
    assert.deepEqual(readFileSync(join(root, targets[1])), local);
    restoreUpdateBackup({ root, backupPath: result.backup });
    assert.deepEqual(readFileSync(join(root, targets[0])), contents);
    assert.deepEqual(readFileSync(join(root, targets[1])), local);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(oldPackage, { recursive: true, force: true });
  }
});

function newProject() {
  return mkdtempSync(join(tmpdir(), 'aikido-update-project-'));
}

function rtkEnvironment(name, enabled) {
  const bin = join(workspace, name);
  mkdirSync(bin, { recursive: true });
  if (enabled) {
    const command = join(bin, 'rtk');
    writeFileSync(command, `#!${process.execPath}\nprocess.stdout.write("rtk 1.1.0\\n");\n`);
    chmodSync(command, 0o755);
  }
  return { ...process.env, PATH: `${bin}${delimiter}${enabled ? process.env.PATH ?? '' : ''}` };
}

test('Zoo Code install and update set the RTK feature flag and gate its instruction file', () => {
  const root = newProject();
  try {
    const installOptions = {
      root,
      packageRoot: adapterBasePackage,
      mode: 'STANDARD',
      projectName: 'RTK feature',
      env: rtkEnvironment('rtk-on', true),
    };
    const installPlan = planBootstrap(installOptions);
    assert.ok(installPlan.files.some(({ target }) => target === '.roo/rules/rtk.md'));
    applyBootstrap({ ...installOptions, expectedPlanId: installPlan.planId });
    assert.equal(JSON.parse(readFileSync(join(root, '.aikido/state/features.json'), 'utf8')).flags.rtk, 'ON');

    const updateOptions = {
      root,
      packageRoot: adapterNextPackage,
      env: rtkEnvironment('rtk-off', false),
    };
    const updatePlan = planUpdate(updateOptions);
    assert.ok(updatePlan.files.some(({ target, action }) => target === '.roo/rules/rtk.md' && action === 'delete'));
    assert.ok(updatePlan.files.some(({ target, value }) => (
      target === '.aikido/state/features.json' && value === 'OFF'
    )));
    applyUpdate({ ...updateOptions, expectedPlanId: updatePlan.planId });
    assert.equal(readFileSync(join(root, '.aikido/state/features.json'), 'utf8').includes('"rtk": "OFF"'), true);
    assert.equal(existsSync(join(root, '.roo/rules/rtk.md')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Kimono and RTK flags update together with reviewed plans and recoverable backups', () => {
  const root = newProject();
  try {
    const tools = JSON.stringify(['mcp__kimono__aikido_snapshot', 'mcp__kimono__aikido_search', 'mcp__kimono__aikido_file']);
    const options = {
      root, packageRoot: adapterBasePackage, mode: 'STANDARD', projectName: 'Kimono and RTK',
      env: { ...rtkEnvironment('kimono-rtk-on', true), AIKIDO_TOOLS: tools },
    };
    const initial = planBootstrap(options);
    assert.equal(initial.files.filter(({ kind }) => kind === 'feature-state').length, 1);
    applyBootstrap({ ...options, expectedPlanId: initial.planId });
    const statePath = join(root, '.aikido/state/features.json');
    const previous = readFileSync(statePath);
    assert.deepEqual(JSON.parse(previous).flags, { kimono: 'ON', rtk: 'ON' });
    const updateOptions = {
      root, packageRoot: adapterNextPackage,
      env: { ...rtkEnvironment('kimono-rtk-off', false), AIKIDO_TOOLS: '[]' },
    };
    const plan = planUpdate(updateOptions);
    assert.equal(plan.files.filter(({ kind }) => kind === 'feature-state').length, 1);
    const inventoryPath = join(root, 'tools.json');
    writeFileSync(inventoryPath, tools);
    const cli = spawnSync(process.execPath, [
      updateCli, '--root', root, '--package', adapterNextPackage, '--tools-file', inventoryPath,
    ], { encoding: 'utf8', env: updateOptions.env });
    assert.equal(cli.status, 0, cli.stderr);
    assert.equal(JSON.parse(cli.stdout).featureFlags.kimono, 'ON');
    assert.deepEqual(readFileSync(statePath), previous);
    const stale = { ...updateOptions, env: { ...updateOptions.env, AIKIDO_TOOLS: tools } };
    assert.throws(() => applyUpdate({ ...stale, expectedPlanId: plan.planId }), /Confirmation/);
    const applied = applyUpdate({ ...updateOptions, expectedPlanId: plan.planId });
    assert.deepEqual(JSON.parse(readFileSync(statePath, 'utf8')).flags, { kimono: 'OFF', rtk: 'OFF' });
    restoreUpdateBackup({ root, backupPath: applied.backup });
    assert.deepEqual(readFileSync(statePath), previous);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('applying an update from the script replaces a stale retained runtime', () => {
  const root = newProject();
  try {
    const installOptions = { root, packageRoot: basePackage, mode: 'STANDARD', projectName: 'Runtime update' };
    applyBootstrap({ ...installOptions, expectedPlanId: planBootstrap(installOptions).planId });
    const parent = join(root, '.aikido/state/cli-runtime');
    mkdirSync(parent, { recursive: true });
    cpSync(adapterBasePackage, join(parent, 'zoo-code'), { recursive: true });
    const args = [join(nextPackage, 'scripts/update-plan.mjs'), '--root', root, '--package', nextPackage, '--trust', 'local'];
    const { planId } = JSON.parse(spawnSync(process.execPath, args, { encoding: 'utf8' }).stdout);
    assert.ok(existsSync(join(parent, 'zoo-code')), 'a plan writes nothing');
    const applied = spawnSync(process.execPath, [...args, '--apply', '--confirm', planId], { encoding: 'utf8' });
    assert.equal(applied.status, 0, applied.stderr);
    assert.equal(existsSync(join(parent, 'zoo-code')), false, 'the stale runtime is gone');
    assert.equal(JSON.parse(readFileSync(join(parent, 'claude-code/package-manifest.json'), 'utf8')).version, '1.5.1-dev');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the licence of the project is kept by the installation and by every update, even forced', () => {
  const root = newProject();
  try {
    writeFileSync(join(root, 'LICENSE'), 'Licence of the project\n');
    const installOptions = { root, packageRoot: basePackage, mode: 'STANDARD', projectName: 'Licensed' };
    const install = planBootstrap(installOptions);
    assert.equal(install.ready, true, JSON.stringify(install.conflicts));
    assert.equal(install.files.find((file) => file.target === 'LICENSE').action, 'keep-local');
    applyBootstrap({ ...installOptions, expectedPlanId: install.planId });
    assert.equal(planBootstrap(installOptions).alreadyInstalled, true);
    for (const force of [false, true]) {
      const options = { root, packageRoot: nextPackage, force };
      const plan = planUpdate(options);
      assert.equal(plan.files.find((file) => file.target === 'LICENSE').action, 'keep-local');
      if (force) applyUpdate({ ...options, expectedPlanId: plan.planId });
    }
    assert.equal(readFileSync(join(root, 'LICENSE'), 'utf8'), 'Licence of the project\n');
    const lock = JSON.parse(readFileSync(join(root, '.aikido/lock.json'), 'utf8'));
    assert.ok(!lock.files.some((file) => file.path === 'LICENSE'), 'never tracked, so never removed');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('force overwrites conflicts except the files named by keep-local', () => {
  const root = newProject();
  try {
    const installOptions = { root, packageRoot: basePackage, mode: 'STANDARD', projectName: 'Forced update' };
    applyBootstrap({ ...installOptions, expectedPlanId: planBootstrap(installOptions).planId });
    const target = '.aikido/hard_points/ai-kido.md';
    writeFileSync(join(root, target), 'Local rule.\n');
    const action = (keepLocal) => planUpdate({ root, packageRoot: nextPackage, force: true, keepLocal })
      .files.find((file) => file.target === target);
    assert.equal(action([]).forced, true);
    assert.equal(action([target]).action, 'keep-local');
    const options = { root, packageRoot: nextPackage, force: true, keepLocal: [target] };
    applyUpdate({ ...options, expectedPlanId: planUpdate(options).planId });
    assert.equal(readFileSync(join(root, target), 'utf8'), 'Local rule.\n');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('explicit keep-local resolution preserves merged bytes and advances only the upstream baseline', () => {
  const root = newProject();
  try {
    const installOptions = { root, packageRoot: basePackage, mode: 'STANDARD', projectName: 'Resolved update' };
    const initial = planBootstrap(installOptions);
    applyBootstrap({ ...installOptions, expectedPlanId: initial.planId });
    const target = '.aikido/hard_points/ai-kido.md';
    const merged = `${readFileSync(join(nextPackage, 'payload', target), 'utf8')}\nPreserved project rule.\n`;
    writeFileSync(join(root, target), merged);
    assert.equal(planUpdate({ root, packageRoot: nextPackage }).ready, false);
    const options = { root, packageRoot: nextPackage, keepLocal: [target] };
    const plan = planUpdate(options);
    assert.equal(plan.ready, true, JSON.stringify(plan.conflicts));
    assert.equal(plan.files.find((file) => file.target === target).action, 'keep-local');
    assert.throws(() => applyUpdate({ root, packageRoot: nextPackage, expectedPlanId: plan.planId }), /Confirmation/);
    applyUpdate({ ...options, expectedPlanId: plan.planId });
    assert.equal(readFileSync(join(root, target), 'utf8'), merged);
    assert.equal(
      readFileSync(join(root, '.aikido/state/baseline', target), 'utf8'),
      readFileSync(join(nextPackage, 'payload', target), 'utf8'),
    );
    assert.equal(planUpdate({ root, packageRoot: nextPackage }).ready, true);
    assert.throws(() => planUpdate({ ...options, keepLocal: ['../escape'] }), /safe relative/);
    assert.throws(() => planUpdate({ ...options, keepLocal: ['unknown.md'] }), /Unknown keep-local target/);
    assert.throws(() => planUpdate({ ...options, keepLocal: [target, target] }), /unique safe/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('three-way update applies upstream changes and restores from its verified backup', () => {
  const root = newProject();
  try {
    const lockPath = join(root, '.aikido/lock.json');
    const oldContent = readFileSync(join(basePackage, 'payload/.aikido/hard_points/ai-kido.md'));
    const newContent = readFileSync(join(nextPackage, 'payload/.aikido/hard_points/ai-kido.md'));
    const installOptions = {
      root,
      packageRoot: basePackage,
      mode: 'STANDARD',
      projectName: 'Update test project',
    };
    const bootstrapPlan = planBootstrap(installOptions);
    applyBootstrap({ ...installOptions, expectedPlanId: bootstrapPlan.planId });
    const oldLock = readFileSync(lockPath);

    const plan = planUpdate({ root, packageRoot: nextPackage });
    assert.equal(plan.ready, true, JSON.stringify(plan.conflicts));
    assert.ok(plan.files.some((item) => item.target === '.aikido/hard_points/ai-kido.md' && item.action === 'update'));
    const result = applyUpdate({ root, packageRoot: nextPackage, expectedPlanId: plan.planId });
    assert.equal(result.status, 'updated');
    assert.equal(readFileSync(join(root, '.aikido/hard_points/ai-kido.md')).equals(newContent), true);
    assert.equal(readFileSync(join(root, '.aikido/state/baseline/.aikido/hard_points/ai-kido.md')).equals(newContent), true);
    assert.equal(JSON.parse(readFileSync(lockPath, 'utf8')).aikido.version, '1.5.1-dev');

    const restored = restoreUpdateBackup({ root, backupPath: result.backup });
    assert.equal(restored.status, 'restored');
    assert.equal(readFileSync(lockPath).equals(oldLock), true);
    assert.equal(readFileSync(join(root, '.aikido/hard_points/ai-kido.md')).equals(oldContent), true);
    assert.equal(
      readFileSync(join(root, '.aikido/state/baseline/.aikido/hard_points/ai-kido.md')).equals(oldContent),
      true,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('conflicting local and upstream edits block the whole update without changing the lock', () => {
  const root = newProject();
  try {
    const lockPath = join(root, '.aikido/lock.json');
    const installOptions = {
      root,
      packageRoot: basePackage,
      mode: 'STANDARD',
      projectName: 'Update test project',
    };
    const bootstrapPlan = planBootstrap(installOptions);
    applyBootstrap({ ...installOptions, expectedPlanId: bootstrapPlan.planId });
    const local = Buffer.from('Local edit that differs from upstream.\n');
    const target = join(root, '.aikido/hard_points/ai-kido.md');
    writeFileSync(target, local);
    const oldLock = readFileSync(lockPath);

    const plan = planUpdate({ root, packageRoot: nextPackage });
    assert.equal(plan.ready, false);
    assert.ok(plan.conflicts.some((item) => item.target === '.aikido/hard_points/ai-kido.md'));
    assert.throws(
      () => applyUpdate({ root, packageRoot: nextPackage, expectedPlanId: plan.planId }),
      /Update plan contains conflicts/,
    );
    assert.equal(readFileSync(target).equals(local), true);
    assert.equal(readFileSync(lockPath).equals(oldLock), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('an unchanged upstream file preserves a local edit while advancing the lock version', () => {
  const root = newProject();
  try {
    const installOptions = {
      root,
      packageRoot: basePackage,
      mode: 'STANDARD',
      projectName: 'Update test project',
    };
    const bootstrapPlan = planBootstrap(installOptions);
    applyBootstrap({ ...installOptions, expectedPlanId: bootstrapPlan.planId });
    const local = Buffer.from('Keep this user-authored edit.\n');
    writeFileSync(join(root, '.aikido/hard_points/ai-kido.md'), local);

    const sameContentOutput = buildPackages('1.5.2-dev', 'same-content');
    const sameContentPackage = join(sameContentOutput, 'claude-code');
    const plan = planUpdate({ root, packageRoot: sameContentPackage });
    assert.equal(plan.ready, true, JSON.stringify(plan.conflicts));
    assert.ok(plan.files.some((item) => item.target === '.aikido/hard_points/ai-kido.md' && item.action === 'keep-local'));
    applyUpdate({ root, packageRoot: sameContentPackage, expectedPlanId: plan.planId });
    assert.equal(readFileSync(join(root, '.aikido/hard_points/ai-kido.md')).equals(local), true);
    assert.equal(JSON.parse(readFileSync(join(root, '.aikido/lock.json'), 'utf8')).aikido.version, '1.5.2-dev');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('an upstream-removed adapter file is deleted only while it still matches the installed baseline', () => {
  const root = newProject();
  try {
    const removed = JSON.parse(readFileSync(join(adapterBasePackage, 'package-manifest.json'), 'utf8'))
      .projectFiles.find((file) => file.target.startsWith('.roo/commands/'));
    assert.ok(removed, 'Zoo Code package must include native command adapters');
    removeProjectFile(adapterNextPackage, removed.target);
    const installOptions = {
      root,
      packageRoot: adapterBasePackage,
      mode: 'STANDARD',
      projectName: 'Update test project',
    };
    const bootstrapPlan = planBootstrap(installOptions);
    applyBootstrap({ ...installOptions, expectedPlanId: bootstrapPlan.planId });
    assert.ok(readFileSync(join(root, removed.target)));

    const plan = planUpdate({ root, packageRoot: adapterNextPackage });
    assert.equal(plan.ready, true, JSON.stringify(plan.conflicts));
    assert.ok(plan.files.some((item) => item.target === removed.target && item.action === 'delete'));
    applyUpdate({ root, packageRoot: adapterNextPackage, expectedPlanId: plan.planId });
    assert.throws(() => readFileSync(join(root, removed.target)), { code: 'ENOENT' });
  } finally {
    rmSync(root, { recursive: true, force: true });
    const manifestPath = join(adapterNextPackage, 'package-manifest.json');
    const modified = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const original = JSON.parse(readFileSync(join(adapterBasePackage, 'package-manifest.json'), 'utf8'));
    modified.projectFiles = original.projectFiles;
    writeFileSync(manifestPath, `${JSON.stringify(modified, null, 2)}\n`);
  }
});

test('an upstream-removed adapter preserves locally modified content as an orphan', () => {
  const root = newProject();
  try {
    const removed = JSON.parse(readFileSync(join(adapterBasePackage, 'package-manifest.json'), 'utf8'))
      .projectFiles.find((file) => file.target.startsWith('.roo/commands/'));
    removeProjectFile(adapterNextPackage, removed.target);
    const installOptions = {
      root,
      packageRoot: adapterBasePackage,
      mode: 'STANDARD',
      projectName: 'Update test project',
    };
    const bootstrapPlan = planBootstrap(installOptions);
    applyBootstrap({ ...installOptions, expectedPlanId: bootstrapPlan.planId });
    const local = Buffer.from('Preserve this customized adapter.\n');
    writeFileSync(join(root, removed.target), local);

    const plan = planUpdate({ root, packageRoot: adapterNextPackage });
    assert.equal(plan.ready, true, JSON.stringify(plan.conflicts));
    assert.ok(plan.files.some((item) => item.target === removed.target && item.action === 'keep-modified-orphan'));
    applyUpdate({ root, packageRoot: adapterNextPackage, expectedPlanId: plan.planId });
    assert.equal(readFileSync(join(root, removed.target)).equals(local), true);
    assert.equal(
      JSON.parse(readFileSync(join(root, '.aikido/lock.json'), 'utf8')).files.some((item) => item.path === removed.target),
      false,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
    const manifestPath = join(adapterNextPackage, 'package-manifest.json');
    const modified = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const original = JSON.parse(readFileSync(join(adapterBasePackage, 'package-manifest.json'), 'utf8'));
    modified.projectFiles = original.projectFiles;
    writeFileSync(manifestPath, `${JSON.stringify(modified, null, 2)}\n`);
  }
});

test('local edits inside a managed block conflict instead of being overwritten', () => {
  const root = newProject();
  try {
    const installOptions = {
      root,
      packageRoot: basePackage,
      mode: 'STANDARD',
      projectName: 'Update test project',
    };
    const bootstrapPlan = planBootstrap(installOptions);
    applyBootstrap({ ...installOptions, expectedPlanId: bootstrapPlan.planId });
    const path = join(root, 'AGENTS.md');
    const marker = '<!-- aikido:end id=core -->';
    const customized = readFileSync(path, 'utf8').replace(marker, 'Local customization.\n' + marker);
    writeFileSync(path, customized);

    const plan = planUpdate({ root, packageRoot: blockUpdatePackage });
    assert.equal(plan.ready, false);
    assert.ok(plan.conflicts.some((item) => item.target === 'AGENTS.md' && item.kind === 'managed-block'));
    assert.equal(readFileSync(path, 'utf8'), customized);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('update CLI previews, applies the reviewed plan and restores its backup', () => {
  const root = newProject();
  try {
    const installOptions = {
      root,
      packageRoot: basePackage,
      mode: 'STANDARD',
      projectName: 'Update test project',
    };
    const bootstrapPlan = planBootstrap(installOptions);
    applyBootstrap({ ...installOptions, expectedPlanId: bootstrapPlan.planId });

    const args = ['--root', root, '--package', nextPackage];
    const preview = spawnSync(process.execPath, [updateCli, ...args], { encoding: 'utf8' });
    assert.equal(preview.status, 0, preview.stderr);
    const plan = JSON.parse(preview.stdout);
    assert.equal(plan.ready, true);

    const applied = spawnSync(process.execPath, [
      updateCli, ...args, '--apply', '--confirm', plan.planId,
    ], { encoding: 'utf8' });
    assert.equal(applied.status, 0, applied.stderr);
    const result = JSON.parse(applied.stdout);
    assert.equal(result.status, 'updated');

    const recovered = spawnSync(process.execPath, [
      updateCli, '--root', root, '--recover', result.backup,
    ], { encoding: 'utf8' });
    assert.equal(recovered.status, 0, recovered.stderr);
    assert.equal(JSON.parse(recovered.stdout).status, 'restored');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('legacy migration records a source baseline without rewriting project-owned files', () => {
  const root = newProject();
  try {
    const hardPoints = join(root, '.aikido/hard_points');
    mkdirSync(hardPoints, { recursive: true });
    const canonical = readFileSync(join(basePackage, 'payload/.aikido/hard_points/ai-kido.md'));
    const customized = Buffer.concat([canonical, Buffer.from('\nLegacy local customization.\n')]);
    writeFileSync(join(hardPoints, 'ai-kido.md'), customized);
    writeFileSync(
      join(hardPoints, 'ai-kido-light.md'),
      readFileSync(join(basePackage, 'payload/.aikido/hard_points/ai-kido-light.md')),
    );
    mkdirSync(join(root, '.aikido/gen'), { recursive: true });
    mkdirSync(join(root, '.aikido/spec'), { recursive: true });
    writeFileSync(join(root, '.aikido/index.md'), 'User-owned index.\n');
    writeFileSync(join(root, '.aikido/gen/custom.md'), 'User-generated content.\n');
    writeFileSync(join(root, '.aikido/spec/custom.md'), 'User specifications.\n');
    writeFileSync(join(root, 'AGENTS.md'), 'User instructions without a managed block.\n');

    const before = {
      index: readFileSync(join(root, '.aikido/index.md')),
      gen: readFileSync(join(root, '.aikido/gen/custom.md')),
      spec: readFileSync(join(root, '.aikido/spec/custom.md')),
      agents: readFileSync(join(root, 'AGENTS.md')),
    };
    const plan = planMigration({ root, packageRoot: basePackage });
    assert.equal(plan.ready, true, JSON.stringify(plan.conflicts));
    assert.ok(plan.files.some((item) => item.target === '.aikido/hard_points/ai-kido.md' && item.action === 'keep-local'));
    assert.equal(plan.files.some((item) => item.target === '.aikido/index.md'), false);
    const preview = spawnSync(process.execPath, [
      updateCli, '--root', root, '--package', basePackage, '--migrate',
    ], { encoding: 'utf8' });
    assert.equal(preview.status, 0, preview.stderr);
    const cliPlan = JSON.parse(preview.stdout);
    const applied = spawnSync(process.execPath, [
      updateCli, '--root', root, '--package', basePackage, '--migrate', '--apply', '--confirm', cliPlan.planId,
    ], { encoding: 'utf8' });
    assert.equal(applied.status, 0, applied.stderr);
    const result = JSON.parse(applied.stdout);
    assert.equal(result.status, 'migrated');

    const lock = JSON.parse(readFileSync(join(root, '.aikido/lock.json'), 'utf8'));
    assert.equal(lock.mode, 'UNSET');
    assert.ok(lock.files.some((item) => item.path === '.aikido/hard_points/ai-kido.md'));
    assert.equal(readFileSync(join(root, '.aikido/hard_points/ai-kido.md')).equals(customized), true);
    assert.equal(readFileSync(join(root, '.aikido/index.md')).equals(before.index), true);
    assert.equal(readFileSync(join(root, '.aikido/gen/custom.md')).equals(before.gen), true);
    assert.equal(readFileSync(join(root, '.aikido/spec/custom.md')).equals(before.spec), true);
    assert.equal(readFileSync(join(root, 'AGENTS.md')).equals(before.agents), true);
    assert.equal(
      readFileSync(join(root, '.aikido/state/baseline/.aikido/hard_points/ai-kido.md')).equals(canonical),
      true,
    );

    const restored = restoreUpdateBackup({ root, backupPath: result.backup });
    assert.equal(restored.status, 'restored');
    assert.throws(() => readFileSync(join(root, '.aikido/lock.json')), { code: 'ENOENT' });
    assert.equal(readFileSync(join(root, '.aikido/hard_points/ai-kido.md')).equals(customized), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('adapter uninstall preserves modified wrappers and method knowledge, with recoverable changes', () => {
  const root = newProject();
  try {
    const manifest = JSON.parse(readFileSync(join(antigravityBasePackage, 'package-manifest.json'), 'utf8'));
    const wrappers = manifest.projectFiles.filter((item) => item.target.startsWith('.agents/skills/'));
    assert.ok(wrappers.length >= 2, 'Antigravity package must include multiple project Skill files');
    const installOptions = {
      root,
      packageRoot: antigravityBasePackage,
      mode: 'STANDARD',
      projectName: 'Update test project',
    };
    const bootstrapPlan = planBootstrap(installOptions);
    applyBootstrap({ ...installOptions, expectedPlanId: bootstrapPlan.planId });
    const knowledgePath = join(root, '.aikido/hard_points/ai-kido.md');
    const knowledge = readFileSync(knowledgePath);
    const customized = Buffer.from('Customized host command.\n');
    writeFileSync(join(root, wrappers[0].target), customized);

    const plan = planUninstall({ root });
    assert.equal(plan.ready, true, JSON.stringify(plan.conflicts));
    assert.ok(plan.files.some((item) => item.target === wrappers[0].target && item.action === 'keep-modified'));
    assert.ok(plan.files.some((item) => item.target === wrappers[1].target && item.action === 'remove'));
    const preview = spawnSync(process.execPath, [updateCli, '--root', root, '--uninstall'], { encoding: 'utf8' });
    assert.equal(preview.status, 0, preview.stderr);
    const cliPlan = JSON.parse(preview.stdout);
    const applied = spawnSync(process.execPath, [
      updateCli, '--root', root, '--uninstall', '--apply', '--confirm', cliPlan.planId,
    ], { encoding: 'utf8' });
    assert.equal(applied.status, 0, applied.stderr);
    const result = JSON.parse(applied.stdout);
    assert.equal(result.status, 'uninstalled');
    assert.equal(readFileSync(join(root, wrappers[0].target)).equals(customized), true);
    assert.throws(() => readFileSync(join(root, wrappers[1].target)), { code: 'ENOENT' });
    assert.equal(readFileSync(knowledgePath).equals(knowledge), true);
    assert.doesNotMatch(readFileSync(join(root, 'AGENTS.md'), 'utf8'), /aikido:begin id=core/);

    restoreUpdateBackup({ root, backupPath: result.backup });
    assert.ok(readFileSync(join(root, wrappers[1].target)));
    assert.match(readFileSync(join(root, 'AGENTS.md'), 'utf8'), /aikido:begin id=core/);
    assert.equal(readFileSync(knowledgePath).equals(knowledge), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
