#!/usr/bin/env node
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';
import { toolInventoryEnvironment } from '../lib/features.mjs';
import { parseSyncOnly, syncHosts } from '../lib/sync-hosts.mjs';
import {
  applyMigration, applyUninstall, applyUpdate, planMigration, planUninstall, planUpdate, reportRetainedRuntime, restoreUpdateBackup,
} from '../lib/update-plan.mjs';

function parseArgs(argv) {
  const result = { flags: new Set() };
  const flags = new Set(['--apply', '--migrate', '--uninstall', '--sync-hosts', '--force']);
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith('--')) throw new Error(`Unexpected argument: ${key}`);
    if (flags.has(key)) {
      if (result.flags.has(key)) throw new Error(`Duplicate argument: ${key}`);
      result.flags.add(key);
      continue;
    }
    const value = argv[i + 1];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${key}`);
    if (Object.hasOwn(result, key)) throw new Error(`Duplicate argument: ${key}`);
    result[key] = value;
    i += 1;
  }
  return result;
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const force = options.flags.has('--force');
    if (force && (options.flags.has('--migrate') || options.flags.has('--uninstall') || options['--recover'])) {
      throw new Error('--force is only valid for an existing project update');
    }
    const trust = options['--trust'] ?? 'verified';
    if (!['verified', 'local'].includes(trust)) throw new Error('--trust must be verified or local');
    if (options['--trust'] && (options.flags.has('--uninstall') || options['--recover'])) {
      throw new Error('--trust is only valid with a package (install, update or migration)');
    }
    const syncOnly = parseSyncOnly(options['--sync-only']);
    if (syncOnly && (options.flags.has('--uninstall') || options['--recover'])) {
      throw new Error('--sync-only is only valid with a package (install, update or migration)');
    }
    const root = resolve(options['--root'] ?? process.cwd());
    const keepLocal = options['--keep-local']?.split(',') ?? [];
    if (options['--keep-local'] && (options.flags.has('--migrate') || options.flags.has('--uninstall') || options['--recover'])) {
      throw new Error('--keep-local is only valid for an existing project update');
    }
    if (options.flags.has('--migrate') && options.flags.has('--uninstall')) {
      throw new Error('--migrate and --uninstall cannot be combined');
    }
    if (options.flags.has('--sync-hosts')
      && (!options.flags.has('--apply') || options.flags.has('--uninstall') || options['--recover'])) {
      throw new Error('--sync-hosts is only valid when applying an install, update or migration');
    }
    if (options['--recover']) {
      if (options['--package'] || options.flags.has('--apply') || options['--confirm']
        || options['--mode'] || options.flags.has('--migrate') || options.flags.has('--uninstall')) {
        throw new Error('--recover cannot be combined with package update options');
      }
      const result = restoreUpdateBackup({ root, backupPath: options['--recover'] });
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    } else if (options.flags.has('--uninstall')) {
      if (options['--package'] || options['--mode']) throw new Error('--uninstall cannot use --package or --mode');
      if (options.flags.has('--apply') && !options['--confirm']) {
        throw new Error('--confirm <plan-id> is required with --apply');
      }
      if (!options.flags.has('--apply') && options['--confirm']) {
        throw new Error('--confirm is only valid with --apply');
      }
      const plan = planUninstall({ root });
      if (options.flags.has('--apply')) {
        const result = applyUninstall({ root, expectedPlanId: options['--confirm'] });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } else {
        process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`);
        if (!plan.ready) process.exitCode = 2;
      }
    } else {
      if (options['--mode'] && !options.flags.has('--migrate')) {
        throw new Error('--mode is only valid with --migrate');
      }
      if (!options['--package']) throw new Error('--package <directory> is required');
      if (options.flags.has('--apply') && !options['--confirm']) {
        throw new Error('--confirm <plan-id> is required with --apply');
      }
      if (!options.flags.has('--apply') && options['--confirm']) {
        throw new Error('--confirm is only valid with --apply');
      }
      const packageRoot = resolve(options['--package']);
      if (options.flags.has('--migrate')) {
        const mode = options['--mode'] ?? 'UNSET';
        const plan = planMigration({ root, packageRoot, mode });
        if (options.flags.has('--apply')) {
          const result = applyMigration({ root, packageRoot, mode, expectedPlanId: options['--confirm'] });
          Object.assign(result, reportRetainedRuntime(root, packageRoot));
          if (options.flags.has('--sync-hosts')) result.hostSync = syncHosts({ root, hosts: syncOnly, env: process.env });
          process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        } else {
          process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`);
          if (!plan.ready) process.exitCode = 2;
        }
      } else if (options.flags.has('--apply')) {
        const env = toolInventoryEnvironment(process.env, options['--tools-file']);
        const result = applyUpdate({ root, packageRoot, expectedPlanId: options['--confirm'], keepLocal, env, trust, force });
        Object.assign(result, reportRetainedRuntime(root, packageRoot));
        if (options.flags.has('--sync-hosts')) result.hostSync = syncHosts({ root, hosts: syncOnly, env });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } else {
        const plan = planUpdate({
          root, packageRoot, keepLocal, trust, force, env: toolInventoryEnvironment(process.env, options['--tools-file']),
        });
        process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`);
        if (!plan.ready) process.exitCode = 2;
      }
    }
  } catch (error) {
    process.stderr.write(`Update ${process.argv.includes('--apply') ? 'application' : 'planning'} failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}
