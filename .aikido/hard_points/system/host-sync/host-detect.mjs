// Dependency-free detection of the assistant CLIs and editor extensions installed on THIS machine.
// Single source of truth: shipped in every project under .aikido/hard_points/system/host-sync/ and
// reused (copied as lib/host-detect.mjs) by the distribution packages, so `skill-manage`, the
// `create-*` commands, `/maj-aikido` and the npm `aikido` CLI all decide the same way.
//
// Detection never spawns a process: it only looks for executables on PATH and for installed editor
// extensions, so it cannot hang, prompt or run foreign code. Workspace directories (.claude/, .roo/ ...)
// are hints only: they prove somebody used a host in this project, not that its CLI is installed here.
import { accessSync, constants, existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

export const HOST_SIGNALS = Object.freeze({
  'claude-code': { binaries: ['claude'] },
  // In VS Code, Codex ships as the "openai.chatgpt" extension and exposes no `codex` binary on PATH.
  codex: { binaries: ['codex'], extensions: [/^openai\.chatgpt-\d/i] },
  'kiro-cli': { binaries: ['kiro-cli', 'kiro'] },
  // Gemini CLI became Antigravity (`agy`); its VS Code extension installs it in its own folder, outside PATH.
  antigravity: { binaries: ['antigravity', 'agy'], folders: ['.gemini/bin'] },
  'zoo-code': { extensions: [/^zoocodeorganization\.zoo-code-\d/i] },
  // Windsurf became Devin Desktop; Cursor became Grok Build (its project files keep the .cursor/ folder).
  devin: { binaries: ['devin', 'windsurf'] },
  cursor: { binaries: ['cursor', 'cursor-agent'] },
  opencode: { binaries: ['opencode'] },
  atx: { binaries: ['atx'] },
  pi: { binaries: ['pi'] },
  hermes: { binaries: ['hermes'] },
  'amazon-q': { extensions: [/^amazonwebservices\.amazon-q-vscode-\d/i] },
  // Recent VS Code ships Copilot Chat as a built-in extension (`extensions/copilot` in the application).
  'copilot-vscode': { extensions: [/^github\.copilot(?:-chat)?-\d/i], builtin: ['copilot'] },
});
// claude-cowork and copilot-cowork are account or cloud hosts: nothing on this machine proves them,
// so they are chosen explicitly (catalog.json) and never detected.

// Directories that only one host creates: their presence in the workspace is evidence for that host.
// Shared ones (.roo, .agents, .github/*) stay hints because they cannot tell the hosts apart.
const WORKSPACE_MARKERS = Object.freeze({
  '.claude': 'claude-code',
  '.codex': 'codex',
  '.kiro': 'kiro-cli',
  '.devin': 'devin',
  '.cursor': 'cursor',
  '.opencode': 'opencode',
  '.amazonq': 'amazon-q',
  '.aws/atx': 'atx',
  '.pi': 'pi',
  '.hermes': 'hermes',
});

const WORKSPACE_HINTS = Object.freeze({
  '.claude': ['claude-code'],
  '.codex': ['codex'],
  '.kiro': ['kiro-cli'],
  '.roo': ['zoo-code'],
  '.roomodes': ['zoo-code'],
  '.devin': ['devin'],
  '.windsurf': ['devin'],
  '.cursor': ['cursor'],
  '.opencode': ['opencode'],
  '.amazonq': ['amazon-q'],
  '.aws/atx': ['atx'],
  '.pi': ['pi'],
  '.hermes': ['hermes'],
  '.github/agents': ['copilot-vscode', 'copilot-github'],
  '.github/prompts': ['copilot-vscode'],
  '.github/skills': ['copilot-vscode', 'copilot-github'],
  '.agents': ['codex', 'antigravity'],
});

const EXTENSION_DIRECTORIES = ['.vscode/extensions', '.vscode-insiders/extensions', '.vscode-oss/extensions'];

// Extensions bundled inside the editor application, per platform.
function builtinDirectories(env, home, platform) {
  if (env.AIKIDO_BUILTIN_EXTENSION_DIRS !== undefined) return env.AIKIDO_BUILTIN_EXTENSION_DIRS.split(delimiter).filter(Boolean);
  if (env.AIKIDO_EXTENSION_DIRS !== undefined) return []; // an isolated extension set (tests) excludes the machine's editors
  const apps = ['Visual Studio Code', 'Visual Studio Code - Insiders'];
  if (platform === 'darwin') {
    return apps.flatMap((app) => ['/Applications', join(home, 'Applications')]
      .map((root) => join(root, `${app}.app`, 'Contents', 'Resources', 'app', 'extensions')));
  }
  if (platform === 'win32') {
    const local = env.LOCALAPPDATA ?? join(home, 'AppData', 'Local');
    return ['Microsoft VS Code', 'Microsoft VS Code Insiders'].map((app) => join(local, 'Programs', app, 'resources', 'app', 'extensions'));
  }
  return ['/usr/share/code', '/usr/lib/code', '/opt/visual-studio-code', '/snap/code/current/usr/share/code']
    .map((root) => join(root, 'resources', 'app', 'extensions'));
}

function executableNames(name, env, platform) {
  if (platform !== 'win32') return [name];
  const extensions = (env.PATHEXT ?? '.EXE;.CMD;.BAT;.COM').split(';').filter(Boolean);
  return [name, ...extensions.map((extension) => `${name}${extension.toLowerCase()}`), ...extensions.map((extension) => `${name}${extension.toUpperCase()}`)];
}

export function findExecutable(name, { env = process.env, platform = process.platform } = {}) {
  const directories = (env.PATH ?? env.Path ?? '').split(delimiter).filter(Boolean);
  for (const directory of directories) {
    for (const candidate of executableNames(name, env, platform)) {
      const path = join(directory, candidate);
      try {
        if (!statSync(path).isFile()) continue;
        if (platform !== 'win32') accessSync(path, constants.X_OK);
        return path;
      } catch {
        // Not present, not a regular file or not executable in this directory.
      }
    }
  }
  return null;
}

function installedExtensions(env, home) {
  const directories = env.AIKIDO_EXTENSION_DIRS !== undefined
    ? env.AIKIDO_EXTENSION_DIRS.split(delimiter).filter(Boolean)
    : EXTENSION_DIRECTORIES.map((directory) => join(home, ...directory.split('/')));
  const names = [];
  for (const directory of directories) {
    try {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        if (entry.isDirectory()) names.push({ name: entry.name, directory });
      }
    } catch {
      // The editor is not installed or has no extension directory.
    }
  }
  return names;
}

/**
 * @param {object} [options]
 * @param {string} [options.root] workspace used only to report hints
 * @param {{hosts: Record<string, {enabled?: boolean, workspace?: unknown}>}} [options.catalog]
 *   distribution catalog; when absent every host known to HOST_SIGNALS is considered
 */
export function detectHosts({
  root, env = process.env, platform = process.platform,
  home = (platform === 'win32' ? env.USERPROFILE : env.HOME) || homedir(), catalog,
} = {}) {
  const usable = (host) => (catalog ? Boolean(catalog.hosts?.[host]?.enabled && catalog.hosts[host].workspace) : host in HOST_SIGNALS);
  const extensions = installedExtensions(env, home);
  const hosts = [];
  const projectBin = root ? join(root, 'node_modules', '.bin') : null;
  for (const [host, signals] of Object.entries(HOST_SIGNALS)) {
    if (!usable(host)) continue;
    const evidence = [];
    for (const binary of signals.binaries ?? []) {
      const own = (signals.folders ?? []).map((folder) => join(home, ...folder.split('/'))).join(delimiter);
      const path = findExecutable(binary, { env, platform }) ?? (own ? findExecutable(binary, { env: { ...env, PATH: own }, platform }) : null);
      if (path) {
        evidence.push({ kind: 'binary', name: binary, path });
        continue;
      }
      // A CLI installed as a dependency of this project (npm, pnpm, yarn) is not on the global PATH.
      const local = projectBin ? findExecutable(binary, { env: { ...env, PATH: projectBin }, platform }) : null;
      if (local) evidence.push({ kind: 'workspace-binary', name: binary, path: local });
    }
    for (const name of signals.builtin ?? []) {
      const directory = builtinDirectories(env, home, platform).find((dir) => existsSync(join(dir, name, 'package.json')));
      if (directory) evidence.push({ kind: 'builtin-extension', name, path: join(directory, name) });
    }
    for (const pattern of signals.extensions ?? []) {
      const found = extensions.find(({ name }) => pattern.test(name));
      if (found) evidence.push({ kind: 'extension', name: found.name, path: join(found.directory, found.name) });
    }
    if (root) {
      for (const [marker, owner] of Object.entries(WORKSPACE_MARKERS)) {
        if (owner === host && existsSync(join(root, marker))) evidence.push({ kind: 'workspace', name: marker, path: join(root, marker) });
      }
    }
    if (evidence.length) hosts.push({ host, evidence });
  }

  const detected = new Set(hosts.map(({ host }) => host));
  const hints = [];
  if (root) {
    for (const [marker, candidates] of Object.entries(WORKSPACE_HINTS)) {
      if (!existsSync(join(root, ...marker.split('/')))) continue;
      for (const host of candidates) {
        if (detected.has(host) || !usable(host) || hints.some((hint) => hint.host === host)) continue;
        hints.push({ host, marker, reason: 'workspace directory exists but no matching CLI or extension was found on this machine' });
      }
    }
  }
  return { schemaVersion: 1, hosts, hints };
}
