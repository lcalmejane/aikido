import { spawnSync } from 'node:child_process';

// `claude plugin validate` checks the format of a package: no model, account or key is used.
// Without the command, the check is skipped on a workstation and stays mandatory in CI, which installs it.
export function skipWithoutClaude(env = process.env) {
  if (env.CI) return false;
  return spawnSync('claude', ['--version'], { env, stdio: 'ignore' }).error?.code === 'ENOENT'
    && 'claude is not installed: the package format is checked in CI';
}
