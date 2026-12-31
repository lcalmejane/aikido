#!/usr/bin/env node
import { createHash } from 'node:crypto';
import {
  existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync,
} from 'node:fs';
import { dirname, join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HOSTS, isPrivateTaskStorePath, isPrivateTaskStorePathWithin, isPrivateTaskStoreRoot, isSafeRelativePath,
} from '../lib/lock.mjs';
import { appliesToHost, hostSkills, loadCatalog, parseHostsField } from '../lib/catalog.mjs';
import { bundleManifest, buildBundles } from './bundle-skills.mjs';
import {
  CONTRACT_SOURCE, CONTRACT_TARGET, contractTarget, localizeContract,
} from '../lib/skill-contract.mjs';
import { NODE_BASELINE } from '../lib/node-runtime.mjs';
import { DIRECTORY_ICON, DIRECTORY_PLUGIN } from '../lib/package.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const COMMAND_DELIVERY = new Set([
  'native-command',
  'native-prompt',
  'native-plugin-prompt',
  'native-skill-command',
  'fallback-skill',
  'bundled-skill',
  'rule-file',
  'entry-skill',
  'unverified',
]);
const AGENT_FORMATS = new Set(['claude-plugin', 'copilot', 'codex', 'kiro', 'antigravity', 'roomodes', 'devin', 'cursor', 'opencode']);
const PLUGIN_AGENT_FORMATS = new Set(['claude-plugin']);
// Tests exercise this repository (fixtures, wrappers, evaluations): they never ship in a package.
export const isShipped = (path) => !path.endsWith('.test.mjs');
const PACKAGING = new Set(['native-commands', 'skill-per-command', 'bundles', 'rules', 'skills']);
const CAPABILITIES = ['read', 'write', 'shell', 'delegate'];
export const PRIVATE_BOUNDARY_RUNTIME = [
  '.aikido/hard_points/system/structure/scripts/lib/private-task-store.mjs',
];
export const REFERENCE_PAYLOAD = [
  '.aikido/hard_points/system/optimize/eval-run.mjs',
  '.aikido/hard_points/agents/references/agent-aikido-balancer-reporting.md',
  '.aikido/hard_points/agents/references/agent-aikido-balancer-strategy.md',
  '.aikido/hard_points/agents/references/agent-aikido-bank-populate-integration.md',
  '.aikido/hard_points/agents/references/agent-aikido-bank-populate-workflow.md',
  '.aikido/hard_points/agents/references/agent-aikido-doc-header-operations.md',
  '.aikido/hard_points/agents/references/agent-aikido-doc-header-reporting.md',
  '.aikido/hard_points/agents/references/agent-aikido-fusion-merge.md',
  '.aikido/hard_points/agents/references/agent-aikido-maj-md-index-reporting.md',
  '.aikido/hard_points/agents/references/agent-aikido-maj-md-index-strategy.md',
  '.aikido/hard_points/agents/references/agent-aikido-raci-delegator-classification.md',
  '.aikido/hard_points/agents/references/explore-bank-legacy.md',
  '.aikido/hard_points/commands/references/check-cli-hosts.md',
  '.aikido/hard_points/commands/references/create-analyse-plan-template.md',
  '.aikido/hard_points/commands/references/create-search-plan-template.md',
  '.aikido/hard_points/commands/references/maj-package-update.md',
  '.aikido/hard_points/commands/references/maj-source-selection.md',
  '.aikido/hard_points/commands/references/optimize-command-agents.md',
  '.aikido/hard_points/system/maj/plans/release-index.md',
];
export const SOURCE_EXPORT_EXTRAS = [
  '.aikido/hard_points/system/optimize/eval-run.test.mjs',
];
// OP6/C1/O1: a skill import that leaves its directory (`../<other>/...`) is packaged once under the
// skill's `_shared/`, mirroring the system layout so shared modules keep their own relative imports.
const SYSTEM_SOURCE = '.aikido/hard_points/system';
const RELATIVE_IMPORT = /(\bfrom\s+|\bimport\s*\(\s*)(['"])(\.{1,2}\/[^'"]+)\2/g;

function sharedSource(dependency, exists) {
  if (!dependency.startsWith('../') || dependency.startsWith('../../')) return null;
  const source = `${SYSTEM_SOURCE}/${dependency.slice('../'.length)}`;
  return exists(source) ? source : null;
}

const readRepoSource = (source) => (existsSync(join(REPO, source)) ? readFileSync(join(REPO, source), 'utf8') : null);

// Adds the modules imported by already-shared modules until the set is closed. `read` returns a
// source's text or null (check-cli reads the project's canonical copy, the build reads this repository).
export function closeSharedModules(shared, read = readRepoSource) {
  const pending = [...shared];
  while (pending.length) {
    const [destination, source] = pending.pop();
    if (!source.endsWith('.mjs')) continue;
    const text = read(source);
    if (text === null) continue;
    for (const [, , , specifier] of text.matchAll(RELATIVE_IMPORT)) {
      const target = posix.normalize(posix.join(posix.dirname(source), specifier));
      if (!target.startsWith(`${SYSTEM_SOURCE}/`)) continue;
      const next = `_shared/${target.slice(SYSTEM_SOURCE.length + 1)}`;
      if (shared.has(next)) continue;
      shared.set(next, target);
      pending.push([next, target]);
    }
  }
  return shared;
}

export const PLAN_VALIDATION_MODULES = [
  ['_shared/plan-validation/validate.mjs', '.aikido/hard_points/system/plan-validation/validate.mjs'],
  ['_shared/structure/scripts/git-ignore.mjs', '.aikido/hard_points/system/structure/scripts/git-ignore.mjs'],
  ['_shared/structure/scripts/lib/private-task-store.mjs',
    '.aikido/hard_points/system/structure/scripts/lib/private-task-store.mjs'],
];

export function packageSkillImports(contents, suffix, shared, exists = (source) => existsSync(join(REPO, source))) {
  if (!suffix.endsWith('.mjs')) return contents;
  const text = contents.toString('utf8');
  return text.replace(/(\bfrom\s+)(['"])(\.\.\/[^'"]+)\2/g, (match, from, quote, specifier) => {
    const dependency = posix.normalize(posix.join(posix.dirname(suffix), specifier));
    const source = sharedSource(dependency, exists);
    if (!source) return match;
    const destination = `_shared/${dependency.slice('../'.length)}`;
    shared.set(destination, source);
    let local = posix.relative(posix.dirname(suffix), destination);
    if (!local.startsWith('.')) local = `./${local}`;
    return `${from}${quote}${local}${quote}`;
  });
}
const CANONICAL_TOOLS = {
  Read: 'read', Grep: 'read', Glob: 'read',
  Edit: 'write', Write: 'write',
  Bash: 'shell', Command: 'shell',
  Task: 'delegate', AgentOutputTool: 'delegate',
};
// Only tool names documented by each host; Antigravity may hang on unknown names.
const HOST_TOOLS = {
  'claude-plugin': { read: ['Read', 'Grep', 'Glob'], write: ['Edit', 'Write'], shell: ['Bash'], delegate: ['Task'] },
  copilot: { read: ['read', 'search'], write: ['edit'], shell: ['execute'], delegate: ['agent'] },
  kiro: { read: ['read'], write: ['write'], shell: ['shell'], delegate: ['subagent'] },
  antigravity: {
    read: ['view_file', 'grep_search'], write: ['replace_file_content'], shell: ['run_command'], delegate: ['invoke_subagent'],
  },
  devin: { read: ['read', 'grep', 'glob'], write: ['edit'], shell: ['exec'], delegate: [] },
  roomodes: { read: ['read'], write: ['edit'], shell: ['command'], delegate: [] },
};

function within(root, path) {
  if (!isSafeRelativePath(path)) throw new Error(`Unsafe relative path: ${path}`);
  const absolute = resolve(root, ...path.split('/'));
  if (absolute !== root && !absolute.startsWith(`${root}${sep}`)) throw new Error(`Path escapes root: ${path}`);
  return absolute;
}

function assertSourcePath(path, type, root = REPO) {
  if (!isSafeRelativePath(path)) throw new Error(`Unsafe source path: ${path}`);
  if (isPrivateTaskStorePathWithin(root, path)) throw new Error(`Private Task Store paths cannot be packaged: ${path}`);
  let absolute = root;
  const parts = path.split('/');
  let info;
  for (let i = 0; i < parts.length; i += 1) {
    absolute = join(absolute, parts[i]);
    info = lstatSync(absolute);
    if (info.isSymbolicLink()) throw new Error(`Symbolic links are not valid catalog sources: ${parts.slice(0, i + 1).join('/')}`);
    if (i < parts.length - 1 && !info.isDirectory()) throw new Error(`Non-directory source component: ${parts.slice(0, i + 1).join('/')}`);
  }
  if (type === 'file' && !info.isFile()) throw new Error(`Expected a file source: ${path}`);
  if (type === 'directory' && !info.isDirectory()) throw new Error(`Expected a directory source: ${path}`);
  return absolute;
}

function listFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).flatMap((entry) => {
    const absolute = join(directory, entry.name);
    const path = relative(REPO, absolute).split(sep).join('/');
    if (isPrivateTaskStorePathWithin(REPO, path) ||
        (entry.isDirectory() && isPrivateTaskStoreRoot(absolute))) return [];
    if (entry.isSymbolicLink()) throw new Error(`Symbolic link in generated source tree: ${absolute}`);
    return entry.isDirectory() ? listFiles(absolute) : entry.isFile() ? [absolute] : [];
  });
}

function trackedPayload(catalog) {
  const manifest = JSON.parse(readFileSync(join(REPO, 'distribution/payload-files.json'), 'utf8'));
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.files)
      || manifest.files.some((path) => typeof path !== 'string' || !isSafeRelativePath(path)
        || isPrivateTaskStorePath(path)
        || (!path.startsWith('.aikido/hard_points/') && path !== 'LICENSE' && path !== 'TRADEMARK.md'))
      || new Set(manifest.files).size !== manifest.files.length
      || manifest.files.some((path, index) => index > 0 && manifest.files[index - 1] >= path)) {
    throw new Error('Invalid distribution payload file manifest');
  }
  for (const path of manifest.files) assertSourcePath(path, 'file');
  const tracked = manifest.files.filter(isShipped);
  const commandSources = catalog.commands.map((command) => command.source);
  const paths = [...new Set([...tracked, ...commandSources, ...PRIVATE_BOUNDARY_RUNTIME, ...REFERENCE_PAYLOAD])].sort();
  const hardPoints = paths.filter((path) => path.startsWith('.aikido/hard_points/'));
  // Include new catalog sources and explicit runtime references before Git tracking.
  const legal = paths.filter((path) => !path.startsWith('.aikido/hard_points/'));
  if (hardPoints.length === 0 || legal.length !== 2 || !paths.includes('LICENSE') || !paths.includes('TRADEMARK.md')) {
    throw new Error(`Unexpected tracked payload closure: ${hardPoints.length} hard points and ${legal.length} other files`);
  }
  return paths.map((path) => {
    const absolute = assertSourcePath(path, 'file');
    const contents = readFileSync(absolute);
    return {
      path,
      contents,
      sha256: createHash('sha256').update(contents).digest('hex'),
    };
  });
}

export function validateCatalog(catalog) {
  const errors = [];
  if (catalog.schemaVersion !== 1) errors.push('schemaVersion must be 1');
  const checkUnique = (items, label) => {
    const names = items.map((item) => item.name);
    if (new Set(names).size !== names.length) errors.push(`${label} names must be unique`);
  };
  checkUnique(catalog.commands ?? [], 'command');
  checkUnique(catalog.systemSkills ?? [], 'system skill');
  checkUnique(catalog.agents ?? [], 'agent');
  const listedHosts = Object.keys(catalog.hosts ?? {}).sort();
  if (JSON.stringify(listedHosts) !== JSON.stringify([...HOSTS].sort())) errors.push('catalog must classify every known host exactly once');

  for (const command of catalog.commands ?? []) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(command.name ?? '')) errors.push(`Invalid command name: ${command.name}`);
    try {
      const text = readFileSync(assertSourcePath(command.source, 'file'), 'utf8');
      const declared = text.match(/^---\r?\n[\s\S]*?^hosts:\s*(.+?)\s*$/m)?.[1];
      const header = declared ? parseHostsField(declared) : null;
      if (!header) errors.push(`${command.name}: command header needs hosts:`);
      else if (JSON.stringify(header) !== JSON.stringify(command.hosts ?? ['all'])) {
        errors.push(`${command.name}: catalog hosts ${JSON.stringify(command.hosts ?? ['all'])} differ from header ${JSON.stringify(header)}`);
      }
    } catch (error) { errors.push(error.message); }
  }
  for (const skill of catalog.systemSkills ?? []) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(skill.name ?? '')) errors.push(`Invalid system skill name: ${skill.name}`);
    try {
      const dir = assertSourcePath(skill.source, 'directory');
      const skillFile = join(dir, 'SKILL.md');
      if (!existsSync(skillFile)) errors.push(`${skill.name}: missing SKILL.md`);
    } catch (error) { errors.push(error.message); }
  }
  for (const agent of catalog.agents ?? []) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(agent.name ?? '')) errors.push(`Invalid agent name: ${agent.name}`);
    try {
      assertSourcePath(agent.source, 'file');
      agentProfile(agent);
    } catch (error) { errors.push(error.message); }
  }
  for (const [hostId, host] of Object.entries(catalog.hosts ?? {})) {
    if (!HOSTS.includes(hostId)) errors.push(`Unknown host id: ${hostId}`);
    if (!COMMAND_DELIVERY.has(host.commandDelivery)) errors.push(`${hostId}: unknown command delivery`);
    if (host.enabled && host.commandDelivery === 'unverified') errors.push(`${hostId}: unverified delivery cannot be enabled`);
    for (const property of ['commandTarget', 'systemSkillTarget', 'agentTarget']) {
      if (host[property] !== null && host[property] !== undefined && !isSafeRelativePath(host[property])) {
        errors.push(`${hostId}: unsafe ${property}`);
      }
    }
    for (const property of ['commandWrapperSource', 'agentWrapperSource', 'agentWrapperSuffix', 'agentConfiguration']) {
      if (property in host) errors.push(`${hostId}: ${property} is obsolete; wrappers are generated from canonical sources`);
    }
    if (host.enabled && !PACKAGING.has(host.packaging)) errors.push(`${hostId}: enabled hosts need a known packaging`);
    if ((host.packaging === 'bundles') !== (host.commandDelivery === 'bundled-skill')) {
      errors.push(`${hostId}: bundles packaging and bundled-skill delivery go together`);
    }
    if (host.maxFilesPerSkill !== undefined && !(Number.isInteger(host.maxFilesPerSkill) && host.maxFilesPerSkill > 2)) {
      errors.push(`${hostId}: maxFilesPerSkill must be an integer above 2`);
    }
    if ((host.packaging === 'rules') !== (host.commandDelivery === 'rule-file')) {
      errors.push(`${hostId}: rules packaging and rule-file delivery go together`);
    }
    if ((host.packaging === 'skills') !== (host.commandDelivery === 'entry-skill')) {
      errors.push(`${hostId}: skills packaging and entry-skill delivery go together`);
    }
    for (const name of host.systemSkills ?? []) {
      if (!catalog.systemSkills.some((skill) => skill.name === name)) errors.push(`${hostId}: unknown system skill ${name}`);
    }
    if (host.enabled && !host.noAgents && !['bundles', 'rules', 'skills'].includes(host.packaging) && !AGENT_FORMATS.has(host.agentFormat)) errors.push(`${hostId}: enabled hosts need a known agentFormat`);
    if (host.agentFormat && (!host.agentTarget || !isSafeRelativePath(host.agentTarget))) {
      errors.push(`${hostId}: generated agents need a safe agentTarget`);
    }
    if (PLUGIN_AGENT_FORMATS.has(host.agentFormat) && host.projectAgentFiles) {
      errors.push(`${hostId}: plugin agents must not also be copied into the project`);
    }
    if (host.commandDelivery === 'native-plugin-prompt') {
      if (host.commandTarget !== 'com.github.copilot/commands' || host.commandSuffix !== '.prompt.md') {
        errors.push(`${hostId}: plugin prompts must use the Copilot commands namespace and .prompt.md files`);
      }
      if (host.projectCommandFiles) errors.push(`${hostId}: plugin commands must not also be copied into the project`);
    }
    if (host.enabled && !['unverified', 'rule-file', 'entry-skill'].includes(host.commandDelivery) && !host.commandTarget) {
      errors.push(`${hostId}: enabled command delivery needs commandTarget`);
    }
    for (const property of ['projectCommandFiles', 'projectSystemSkillFiles', 'projectAgentFiles']) {
      if (typeof host[property] !== 'boolean') errors.push(`${hostId}: ${property} must be a boolean`);
    }
    if (host.workspace !== null && host.workspace !== undefined) {
      for (const [surfaceName, surface] of Object.entries(host.workspace)) {
        if (surface === null) continue;
        if (!surface || typeof surface !== 'object') {
          errors.push(`${hostId}: workspace.${surfaceName} must be an object or null`);
          continue;
        }
        if (surface.target && !isSafeRelativePath(surface.target)) {
          errors.push(`${hostId}: unsafe workspace.${surfaceName}.target`);
        }
        if (surfaceName === 'commands'
          && (!['file', 'skill'].includes(surface.layout)
            || !['native-command', 'native-prompt', 'native-plugin-prompt', 'native-skill-command', 'fallback-skill'].includes(surface.delivery))) {
          errors.push(`${hostId}: workspace.commands needs a supported layout and delivery`);
        }
        if (surface.legacyTargets && (!Array.isArray(surface.legacyTargets) || surface.legacyTargets.some((path) => !isSafeRelativePath(path)))) {
          errors.push(`${hostId}: workspace.${surfaceName}.legacyTargets must be safe relative paths`);
        }
        if (surfaceName === 'commands' && surface.layout === 'file'
          && !/^\.[a-z]+(?:\.[a-z]+)*$/.test(surface.suffix ?? '')) {
          errors.push(`${hostId}: workspace command files need a dot-prefixed suffix`);
        }
        if (surfaceName === 'agents') {
          if (!['file', 'modes'].includes(surface.layout)) errors.push(`${hostId}: workspace.agents has an unknown layout`);
          if (surface.layout === 'file' && (!AGENT_FORMATS.has(surface.format) || !/^\.[a-z]+(?:\.[a-z]+)*$/.test(surface.suffix ?? ''))) {
            errors.push(`${hostId}: workspace agent files need a known format and dot-prefixed suffix`);
          }
          if (surface.layout === 'modes' && surface.format !== 'roomodes') {
            errors.push(`${hostId}: mode configuration must use the roomodes renderer`);
          }
        }
        if (surfaceName === 'skills' && surface.target && !isSafeRelativePath(surface.target)) {
          errors.push(`${hostId}: unsafe workspace.skills.target`);
        }
      }
    }
    if (host.enabled && !['unverified', 'rule-file', 'entry-skill'].includes(host.commandDelivery) && !/^\.[a-z]+(?:\.[a-z]+)*$/.test(host.commandSuffix ?? '')) {
      if (host.commandDelivery === 'native-command' || host.commandDelivery === 'native-prompt'
        || host.commandDelivery === 'native-plugin-prompt') {
        errors.push(`${hostId}: commandSuffix must be a dot-prefixed extension`);
      }
    }
  }

  for (const command of catalog.commands ?? []) {
    if (catalog.systemSkills?.some((skill) => skill.name === command.name)) {
      errors.push(`${command.name}: a command must not duplicate a system skill`);
    }
  }
  return errors;
}

function commandDescription(source, name) {
  const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const description = frontmatter?.[1].match(/^description:\s*["']?(.+?)["']?\s*$/m)?.[1];
  return (description ?? `Run the AI-KIDO ${name} command`).replaceAll('\\', '\\\\').replaceAll('"', '\\"');
}

const SEARCH_POLICY = 'Before searching, apply `.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate`: '
  + 'prefer Kimono only when its tools are actually exposed to this executor; keep native search for verification or explicit fallback. '
  + 'Never assume parent MCP tools are inherited or widen tool permissions.\n';

// Commands delivered as Skills stay user-invoked, with the field each host documents.
export function explicitSkill(surface, text) {
  const field = { 'disable-model-invocation': 'disable-model-invocation: true', triggers: 'triggers:\n  - user' }[surface?.explicitInvocation];
  return field ? text.replace(/^(---\n[\s\S]*?\n)---\n/, (_, head) => `${head}${field}\n---\n`) : text;
}

export function canonicalCommandWrapper(command, sourceText, invocation = `/${command.name}`) {
  return `---\nname: ${command.name}\ndescription: "${commandDescription(sourceText, command.name)}"\n---\n\n`
    + `# ${invocation}\n\n`
    + `Read and execute \`${command.source}\` from the initialized project's AI-KIDO Memory Bank.`
    + `\n\nRun the AI-KIDO bootstrap first if this project has no \`.aikido/hard_points/\` directory.\n\n${SEARCH_POLICY}`;
}

export function nativeCommandWrapper(command, sourceText) {
  return `---\ndescription: "${commandDescription(sourceText, command.name)}"\n---\n\n`
    + `# /${command.name}\n\n`
    + `Read and execute \`${command.source}\` from the initialized project's AI-KIDO Memory Bank.`
    + `\n\nRun the AI-KIDO bootstrap first if this project has no \`.aikido/hard_points/\` directory.\n\n${SEARCH_POLICY}`;
}

export function agentProfile(agent, sourceRoot = REPO) {
  const text = readFileSync(assertSourcePath(agent.source, 'file', sourceRoot), 'utf8');
  const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
  const description = agent.description
    ?? frontmatter.match(/^description:\s*["']?(.+?)["']?\s*$/m)?.[1];
  if (!description) throw new Error(`${agent.name}: canonical agent needs a description (frontmatter or catalog)`);
  let capabilities = agent.capabilities;
  if (!capabilities) {
    const tools = frontmatter.match(/^tools:\s*\[?(.*?)\]?\s*$/m)?.[1];
    if (!tools) throw new Error(`${agent.name}: canonical agent needs tools (frontmatter) or capabilities (catalog)`);
    capabilities = tools.split(',').map((tool) => tool.trim()).filter(Boolean).map((tool) => {
      const capability = CANONICAL_TOOLS[tool] ?? (/^agent-aikido-[a-z0-9-]+$/.test(tool) ? 'delegate' : null);
      if (!capability) throw new Error(`${agent.name}: unmapped canonical tool ${tool}`);
      return capability;
    });
  }
  for (const capability of capabilities) {
    if (!CAPABILITIES.includes(capability)) throw new Error(`${agent.name}: unknown capability ${capability}`);
  }
  return {
    name: agent.name,
    source: agent.source,
    description: description.length > 1000 ? `${description.slice(0, 997)}...` : description,
    // Every wrapper must at least read its canonical role file.
    capabilities: CAPABILITIES.filter((capability) => capability === 'read' || capabilities.includes(capability)),
    inheritTools: agent.inheritTools === true,
    topLevelOnly: agent.topLevelOnly === true,
  };
}

function hostTools(format, profile) {
  const capabilities = profile.inheritTools ? CAPABILITIES : profile.capabilities;
  return capabilities.flatMap((capability) => HOST_TOOLS[format][capability]);
}

function agentInstructions(profile, format) {
  const collaborationSource = format === 'claude-plugin' && !profile.projectSource
    ? 'When using the bundled role, read `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/system/orchestrator/swarm.md`; '
      + 'for a project-pinned role use `.aikido/hard_points/system/orchestrator/swarm.md`.'
    : 'Read `.aikido/hard_points/system/orchestrator/swarm.md` when delegating or receiving a collaboration brief.';
  const collaboration = `${collaborationSource} Consider useful Swarm parallelism and peer/relay communication `
    + 'only with verified executor tools. Retain context for permitted same-task follow-ups; clean reuse requires '
    + 'a real verified host reset, otherwise use a fresh worker. Never widen this role\'s permissions.\n';
  const source = format === 'claude-plugin'
    ? profile.projectSource
      ? `Read \`${profile.source}\` from this project's AI-KIDO Memory Bank. Run the AI-KIDO bootstrap first if this `
        + 'project has no `.aikido/hard_points/` directory.'
      : `When the project has \`.aikido/lock.json\`, read \`${profile.source}\` from the project. Otherwise read the bundled `
        + `\`\${CLAUDE_PLUGIN_ROOT}/payload/${profile.source}\`. Never write into the plugin cache.`
    : `Read \`${profile.source}\` from this project's AI-KIDO Memory Bank. Run the AI-KIDO bootstrap first if this `
      + 'project has no `.aikido/hard_points/` directory.';
  const scope = format === 'codex'
    ? `\n\nStay within these capabilities: ${profile.capabilities.join(', ')}.`
      + `${profile.capabilities.includes('write') ? '' : ' Do not edit files.'}`
    : '';
  return `# ${profile.name}\n\n${source}\n\n${SEARCH_POLICY}\n${collaboration}\nFollow that file as your complete role definition, then perform the delegated task.${scope}\n`;
}

function yamlList(key, values) {
  return values.length ? `${key}:\n${values.map((value) => `  - ${value}`).join('\n')}\n` : '';
}

export function agentWrapper(format, profile, profiles = []) {
  const name = `name: ${profile.name}\ndescription: ${JSON.stringify(profile.description)}\n`;
  const body = agentInstructions(profile, format);
  if (format === 'claude-plugin') {
    const tools = profile.inheritTools ? '' : `tools: ${hostTools(format, profile).join(', ')}\n`;
    return `---\n${name}${tools}model: inherit\n---\n\n${body}`;
  }
  if (format === 'copilot') {
    const tools = profile.inheritTools ? '' : `tools: ${JSON.stringify(hostTools(format, profile))}\n`;
    const invocation = profile.topLevelOnly ? 'disable-model-invocation: true\n' : '';
    return `---\n${name}${tools}${invocation}---\n\n${body}`;
  }
  if (format === 'kiro') {
    const tools = profile.inheritTools ? '' : yamlList(
      'tools',
      hostTools(format, profile).map((tool) => JSON.stringify(tool)),
    );
    const resources = yamlList('resources', [`file://./${profile.source}`].map((resource) => JSON.stringify(resource)));
    const availableAgents = profiles
      .filter((candidate) => candidate.name !== profile.name && !candidate.topLevelOnly)
      .map((candidate) => candidate.name);
    // Kiro CLI V3 / IDE 1.0 ignore the 2.x toolsSettings: only the listed subagents may be called, and
    // the rule grants nothing by itself (deny everything else, never allow silently).
    const permissions = profile.capabilities.includes('delegate') || profile.inheritTools
      ? `permissions:\n  rules:\n    - capability: subagent\n      match:\n        - "*"\n${yamlList('exclude', availableAgents.map((agent) => JSON.stringify(agent))).trimEnd().replace(/^/gm, '      ')}\n      effect: deny\n`
      : '';
    return `---\n${name}${tools}${resources}${permissions}---\n\n${body}`;
  }
  if (format === 'antigravity') {
    const subagent = profile.topLevelOnly ? 'subagent: false\n' : 'subagent: true\n';
    return `---\n${name}${yamlList('tools', hostTools(format, profile))}`
      + `mainAgent: true\n${subagent}commandExecutionPolicy: sandbox\n---\n\n${body}`;
  }
  if (format === 'devin') {
    const tools = profile.inheritTools ? '' : yamlList('allowed-tools', hostTools(format, profile));
    const nesting = profile.inheritTools || profile.capabilities.includes('delegate') ? 'max-nesting: 1\n' : '';
    return `---\n${name}${tools}${nesting}---\n\n${body}`;
  }
  if (format === 'cursor') {
    const readonly = !profile.inheritTools && !['write', 'shell'].some((item) => profile.capabilities.includes(item));
    return `---\n${name}model: inherit\n${readonly ? 'readonly: true\n' : ''}---\n\n${body}`;
  }
  if (format === 'opencode') {
    // Stable OpenCode 1.x ignores the V2 `permissions` list, which left every tool allowed; V2 translates
    // this map. A file must not mix both. Only missing capabilities are denied, nothing is granted.
    const denied = profile.inheritTools ? [] : [['write', 'edit'], ['shell', 'bash'], ['delegate', 'task']]
      .filter(([capability]) => !profile.capabilities.includes(capability)).map(([, action]) => action);
    const rules = denied.map((action) => `  ${action}: deny\n`).join('');
    return `---\ndescription: ${JSON.stringify(profile.description)}\nmode: ${profile.topLevelOnly ? 'primary' : 'all'}\n`
      + `${rules ? `permission:\n${rules}` : ''}---\n\n${body}`;
  }
  if (format === 'codex') {
    return `name = ${JSON.stringify(profile.name)}\ndescription = ${JSON.stringify(profile.description)}\n`
      + `developer_instructions = ${JSON.stringify(body)}\n`;
  }
  throw new Error(`No per-agent wrapper for format ${format}`);
}

export function rooModes(profiles) {
  const block = (text) => text.trimEnd().split('\n').map((line) => (line ? `      ${line}` : '')).join('\n');
  const modes = profiles.map((profile) => {
    const groups = profile.inheritTools ? [...hostTools('roomodes', profile), 'mcp'] : hostTools('roomodes', profile);
    return `  - slug: ${profile.name}\n`
      + `    name: ${JSON.stringify(`AI-KIDO ${profile.name.replace(/^agent-aikido-/, '')}`)}\n`
      + `    description: ${JSON.stringify(profile.description)}\n`
      + `    roleDefinition: |-\n${block(agentInstructions(profile, 'roomodes'))}\n`
      + `    whenToUse: |-\n${block(profile.description)}\n`
      + `    groups:\n${[...new Set(groups)].map((group) => `      - ${group}`).join('\n')}\n`;
  });
  return `customModes:\n${modes.join('')}`;
}

function copilotPluginManifest(version) {
  return `${JSON.stringify({
    $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
    name: 'aikido',
    version,
    description: 'AI-KIDO - AI Memory Bank Construction Method by Meta harness.',
    license: 'MIT',
  }, null, 2)}\n`;
}

export function portableSkill(skill, sourceText) {
  const frontmatter = sourceText.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/);
  const canonicalDescription = frontmatter?.[1].match(/^description:\s*"?(.+?)"?\s*$/m)?.[1]
    ?? sourceText.match(/^## Description\r?\n+([\s\S]*?)(?:\r?\n\r?\n|$)/m)?.[1];
  const description = (canonicalDescription ?? `AI-KIDO ${skill.name} system skill.`).replace(/\s+/g, ' ').trim();
  if (!frontmatter) {
    return `---\nname: ${skill.name}\ndescription: ${JSON.stringify(description)}\n---\n\n${sourceText}`;
  }
  const lines = frontmatter[1].split(/\r?\n/).filter((line) => (
    !/^(?:name|description):\s*/.test(line)
  ));
  return `---\nname: ${skill.name}\ndescription: ${JSON.stringify(description)}\n`
    + `${lines.length ? `${lines.join('\n')}\n` : ''}---${frontmatter[2]}`
    + sourceText.slice(frontmatter[0].length);
}

// Copied project files keep pointing at the same project files after relocation.
export function rebaseMarkdownLinks(text, sourcePath, targetPath, sourceRoot) {
  return text.replace(/\]\(([^)\s]+)\)/g, (match, link) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(link)) return match;
    const [path, fragment] = link.split(/(?=#)/);
    const resolved = posix.normalize(posix.join(posix.dirname(sourcePath), path));
    if (resolved.startsWith('../') || resolved === sourceRoot || resolved.startsWith(`${sourceRoot}/`)) return match;
    const rebased = posix.relative(posix.dirname(targetPath), resolved) || '.';
    return `](${rebased}${fragment ?? ''})`;
  });
}

function claudePluginCommand(command, sourceText, pluginName) {
  const isUpdater = command.name === 'maj-aikido';
  const projectSource = command.source;
  const pluginSource = `\${CLAUDE_PLUGIN_ROOT}/payload/${command.source}`;
  const sourceRule = isUpdater
    ? `For this update command, always use the bundled command at \`${pluginSource}\` so it can update projects that contain older AI-KIDO instructions.`
    : `If the project has \`${projectSource}\`, use that project-pinned command. Otherwise use the bundled command at \`${pluginSource}\`. Never write into the plugin cache.`;
  const bootstrapRule = command.name === 'init-aikido'
    ? `If \`.aikido/lock.json\` is missing, install the project files before initializing: ask the user `
      + `to choose STANDARD, LIGHT or UNSET, then run \`node "\${CLAUDE_PLUGIN_ROOT}/scripts/bootstrap-plan.mjs" `
      + `--root "<project-root>" --package "\${CLAUDE_PLUGIN_ROOT}" --mode <mode>\`. Show the plan, and only after `
      + `the user confirms its exact plan ID rerun it with \`--apply --confirm <plan-id>\`. Never copy payload files `
      + `manually. Then continue with the project-pinned command.\n\n`
    : '';
  return `---\nname: ${command.name}\ndescription: "${commandDescription(sourceText, command.name)}"\n---\n\n`
    + `# /${pluginName}:${command.name}\n\n`
    + `Check whether the current project has an AI-KIDO installation and read its \`.aikido/lock.json\` first. `
    + `${sourceRule}\n\n`
    + bootstrapRule
    + `Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.`;
}

function claudePluginManifest(version, pluginName) {
  return `${JSON.stringify({
    name: pluginName,
    ...(pluginName === DIRECTORY_PLUGIN ? { displayName: 'AI-KIDO Method' } : {}),
    version,
    description: 'AI-KIDO — AI Memory Bank Construction Method by Meta harness',
    // The Claude directory refuses an author name close to an existing publisher.
    author: { name: pluginName === DIRECTORY_PLUGIN ? 'DEDALE-SOFTWARE' : 'AI-KIDO Team', url: 'https://github.com/lcalmejane/aikido' },
    license: 'MIT',
    icon: `./${pluginName === DIRECTORY_PLUGIN ? DIRECTORY_ICON : 'assets/aikido.png'}`,
  }, null, 2)}\n`;
}

function claudeMarketplaceManifest() {
  return `${JSON.stringify({
    name: 'aikido',
    owner: { name: 'AI-KIDO Team' },
    description: 'AI-KIDO plugin and project bootstrap tools',
    plugins: [{
      name: 'aikido',
      source: '.',
      description: 'AI-KIDO — AI Memory Bank Construction Method by Meta harness',
      author: { name: 'AI-KIDO Team', url: 'https://github.com/lcalmejane/aikido' },
    }],
  }, null, 2)}\n`;
}

function claudePluginReadme(version) {
  return `# AI-KIDO\n\n`
    + `AI-KIDO is an AI Memory Bank Construction Method by Meta harness. This plugin supplies the `
    + `AI-KIDO commands, system skills and available specialist agents for Claude Code. Its bundled `
    + `knowledge payload is read-only and is used to initialize a project when requested.\n\n`
    + `Project runtime scripts require command access and a separately installed stable Node.js `
    + `runtime; Node.js 24 or newer is the baseline. Verify it in the actual execution environment. `
    + `The plugin does not install Node or grant command permissions.\n\n`
    + `Install the plugin, open the intended project, then run \`/aikido:init-aikido\` to review and `
    + `apply the project bootstrap. The plugin does not modify project files on installation. `
    + `Review the displayed plan and explicitly confirm it before files are written.\n\n`
    + `After initialization, project-pinned instructions and the version in \`.aikido/lock.json\` `
    + `remain authoritative. Use \`/aikido:maj-aikido --update\` to plan a method update; plugin `
    + `updates and project method updates are separate. Local project knowledge is never written `
    + `back into this plugin package.\n\n`
    + `## Install\n\n`
    + `Add the marketplace pinned to the immutable release tag, then install the plugin:\n\n`
    + `\`\`\`text\n`
    + `claude plugin marketplace add https://github.com/lcalmejane/aikido.git#aikido-dist-v${version}\n`
    + `claude plugin install aikido@aikido\n`
    + `\`\`\`\n\n`
    + `The repository default branch holds sources, not the marketplace, so always pass a release tag. `
    + `To roll back, remove the marketplace and add it again with an earlier tag.\n`;
}

function claudePluginSkill(skill, contents) {
  const filename = `${skill.source}/SKILL.md`;
  const guidance = `When the project has \`.aikido/lock.json\`, prefer its installed `
    + `\`.aikido/hard_points/\` source. Otherwise read the bundled source at `
    + `\`\${CLAUDE_PLUGIN_ROOT}/payload/${filename}\`. Never write into the plugin cache.\n\n`;
  const frontmatter = contents.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/);
  if (frontmatter) return `${frontmatter[0]}${guidance}${contents.slice(frontmatter[0].length)}`;
  return `---\nname: ${skill.name}\ndescription: "AI-KIDO ${skill.name} system skill."\n---\n\n${guidance}${contents}`;
}

// The directory plugin ships each system Skill as its SKILL.md only: its other files are already
// in the payload, where links and script paths point. A link to a file that only an initialized project has
// becomes plain text.
function directorySkill(skill, contents, inPayload) {
  const base = '../../payload';
  return contents
    .replace(/\[([^\]]*)\]\(([^)\s]+)\)/g, (match, label, link) => {
      if (/^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(link)) return match;
      const [path, fragment] = link.split(/(?=#)/);
      const target = posix.normalize(posix.join(skill.source, path)).replace(/\/$/, '');
      return inPayload(target) ? `[${label}](${base}/${target}${fragment ?? ''})` : label;
    })
    .replaceAll('<skill-dir>', `\${CLAUDE_PLUGIN_ROOT}/payload/${skill.source}`)
    .replaceAll('`_shared/', `\`\${CLAUDE_PLUGIN_ROOT}/payload/${SYSTEM_SOURCE}/`)
    .replace('Never write into the plugin cache.\n', 'Never write into the plugin cache. '
      + `Without a project installation, relative paths and script names below are in \`\${CLAUDE_PLUGIN_ROOT}/payload/${skill.source}/\`.\n`);
}

function coworkWrapper(contents) {
  const frontmatter = contents.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/);
  if (!frontmatter) throw new Error('Cowork wrappers require YAML frontmatter');
  const guidance = '## Cowork execution boundary\n\n'
    + 'Before following the canonical instructions, verify that the plugin root '
    + '`${CLAUDE_PLUGIN_ROOT}` resolves to a readable installed package. Resolve relative references '
    + 'from the canonical source file, not this generated wrapper. Use only tools actually exposed '
    + 'in this Cowork session; Claude Code tool names do not prove that those tools are available here.\n\n'
    + 'Before any project write, confirm the user-selected persistent project folder and its access '
    + 'permissions. Do not assume `${CLAUDE_PROJECT_DIR}`, a host filesystem path, or a temporary '
    + 'session directory is the intended project. Bootstrap, migration, update and removal additionally '
    + 'require an available command tool and Node.js. Use the packaged runtime with explicit '
    + '`--root` and `--package` paths where applicable; review its plan and obtain confirmation '
    + 'of the exact plan ID before applying it. Do not replace the runtime with manual copies.\n\n'
    + 'For `/aikido:init-aikido` without an installed lock, first choose STANDARD, LIGHT or UNSET '
    + 'with the user and run `node "<plugin-root>/scripts/bootstrap-plan.mjs" --root "<project-root>" '
    + '--package "<plugin-root>" --mode <mode>`. Apply only after confirmation using '
    + '`--apply --confirm <plan-id>`, then follow the canonical initialization command.\n\n'
    + 'If a required path, tool, runtime or permission is unavailable, stop before writing and report '
    + '`AIKIDO_COWORK_UNAVAILABLE` with the missing prerequisite. Do not install dependencies, '
    + 'change permissions or claim success to bypass the restriction. Never write into the plugin cache. '
    + 'These are prompt instructions, not a host-enforced sandbox.\n\n';
  return `${frontmatter[0]}\n${guidance}${contents.slice(frontmatter[0].length)}`;
}

function writeOutput(root, path, text, outputFiles, role = 'adapter') {
  const absolute = within(root, path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, text);
  outputFiles.push({ path, role, sha256: createHash('sha256').update(text).digest('hex') });
}

export function buildDistribution({
  outDir,
  catalog = loadCatalog(),
  sourceRevision = 'uncommitted',
  version = catalog.version,
  // `aikido-method` builds the Claude directory plugin alone, at the root of outDir (`aikido` is another publisher's name there).
  pluginName = 'aikido',
}) {
  const directory = pluginName === DIRECTORY_PLUGIN;
  if (!directory && pluginName !== 'aikido') throw new Error(`Unknown plugin name: ${pluginName}`);
  const errors = validateCatalog(catalog);
  if (errors.length) throw new Error(`Invalid distribution catalog:\n${errors.join('\n')}`);
  if (sourceRevision !== 'uncommitted' && !/^[0-9a-f]{40}$/.test(sourceRevision ?? '')) {
    throw new Error('sourceRevision must be "uncommitted" or a full lowercase 40-character commit SHA');
  }
  if (!/^\d+\.\d+(\.\d+)?(-[0-9A-Za-z.-]+)?$/.test(version)) throw new Error('version must be a semantic version');
  const payload = trackedPayload(catalog);
  const source = sourceRevision === 'uncommitted'
    ? { type: 'local', ref: 'workspace' }
    : { type: 'git', ref: 'github:lcalmejane/aikido', commit: sourceRevision };
  const outputRoot = resolve(outDir);
  if (existsSync(outputRoot)) {
    const info = lstatSync(outputRoot);
    if (info.isSymbolicLink() || !info.isDirectory()) throw new Error('Output path must be a new or empty directory');
    if (readdirSync(outputRoot).length) throw new Error('Output directory must be empty; refusing to overwrite generated or user files');
  } else {
    mkdirSync(outputRoot, { recursive: true });
  }

  const reports = [];
  for (const [hostId, host] of Object.entries(catalog.hosts).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (directory && hostId !== 'claude-code') continue;
    if (!host.enabled) {
      reports.push({ host: hostId, status: host.qualification, generated: false, reason: host.reason });
      continue;
    }
    const packageRoot = directory ? outputRoot : join(outputRoot, hostId);
    mkdirSync(packageRoot, { recursive: true });
    const outputFiles = [];
    const projectFiles = [];
    const payloadFiles = [];
    const outputPaths = new Set();
    const writeUnique = (
      path,
      contents,
      role = 'adapter',
      projectTarget = null,
      origin = 'adapter',
      policy = 'three-way',
      feature = null,
    ) => {
      if (outputPaths.has(path)) throw new Error(`${hostId}: duplicate generated target ${path}`);
      outputPaths.add(path);
      const file = { path, role, sha256: createHash('sha256').update(contents).digest('hex') };
      writeOutput(packageRoot, path, contents, outputFiles, role);
      if (projectTarget) {
        projectFiles.push({
          source: path,
          target: projectTarget,
          sha256: file.sha256,
          origin,
          policy,
          ...(feature ? { feature } : {}),
        });
      }
      return file;
    };

    for (const entry of payload) {
      const packagePath = `payload/${entry.path}`;
      writeUnique(packagePath, entry.contents, 'payload');
      payloadFiles.push({
        source: entry.path,
        target: entry.path,
        packagePath,
        sha256: entry.sha256,
        origin: 'payload',
        policy: 'three-way',
      });
    }
    const templatesDir = assertSourcePath('distribution/templates', 'directory');
    for (const file of listFiles(templatesDir)) {
      const templatePath = relative(templatesDir, file).split(sep).join('/');
      writeUnique(`templates/${templatePath}`, readFileSync(file), 'template');
    }
    for (const path of [
      'distribution/lib/bootstrap-plan.mjs',
      'distribution/lib/catalog.mjs',
      'distribution/lib/features.mjs',
      'distribution/lib/sync-hosts.mjs',
      'distribution/lib/lock.mjs',
      'distribution/lib/paths.mjs',
      'distribution/lib/skill-contract.mjs',
      'distribution/lib/managed-blocks.mjs',
      'distribution/lib/node-runtime.mjs',
      'distribution/lib/package.mjs',
      'distribution/lib/version.mjs',
      'distribution/lib/templates.mjs',
      'distribution/lib/tools.mjs',
      'distribution/lib/update-plan.mjs',
      'distribution/scripts/bootstrap-plan.mjs',
      'distribution/scripts/build.mjs',
      'distribution/scripts/bundle-skills.mjs',
      'distribution/scripts/check-cli.mjs',
      'distribution/scripts/check-aikido-consumer.mjs',
      'distribution/scripts/sync-aikido.mjs',
      'distribution/scripts/sync-hosts.mjs',
      'distribution/scripts/task.mjs',
      'distribution/scripts/update-plan.mjs',
      'distribution/scripts/validate-package.mjs',
      'distribution/lib/check-cli.mjs',
    ]) {
      const packagePath = path.replace(/^distribution\//, '');
      writeUnique(packagePath, readFileSync(assertSourcePath(path, 'file')), 'runtime');
    }
    for (const file of ['index.mjs', 'index.d.ts', 'cli.mjs', 'private-plan-import.mjs', 'hosted-cli.mjs', 'module-link.mjs', 'workflow-library.mjs', 'workflow.mjs', 'chain.mjs', 'parallel-plan.mjs', 'lifecycle.mjs', 'sync.mjs', 'move.mjs', 'task-transfer.mjs']) {
      const source = `.aikido/hard_points/system/task-store/${file}`;
      writeUnique(`lib/task-store/${file}`, readFileSync(assertSourcePath(source, 'file')), 'runtime');
    }
    // Same link rewrite as the 1.6.0 migration, for sync-aikido.mjs (catalog repositories).
    writeUnique('lib/migrate-aikido-dir.mjs', readFileSync(assertSourcePath('.aikido/hard_points/system/maj/scripts/migrate-aikido-dir.mjs', 'file')), 'runtime');
    writeUnique('lib/topology.mjs', readFileSync(assertSourcePath('.aikido/hard_points/system/structure/scripts/freshness.mjs', 'file')), 'runtime');
    writeUnique('lib/deps-check.mjs', readFileSync(assertSourcePath('.aikido/hard_points/system/aikido-deps/deps-check.mjs', 'file')), 'runtime');
    // One detection implementation, shared with the project (.aikido/.../system/host-sync/).
    writeUnique('lib/host-detect.mjs', readFileSync(assertSourcePath('.aikido/hard_points/system/host-sync/host-detect.mjs', 'file')), 'runtime');
    writeUnique('catalog.json', readFileSync(assertSourcePath('distribution/catalog.json', 'file')), 'runtime');
    writeUnique('RUNTIME.md', `# Runtime requirements\n\n`
      + `The shared project runtime uses stable Node.js ${NODE_BASELINE}+ and a command tool with access `
      + `to the target project. The package does not install Node or grant permissions. `
      + `Run \`node --version\` in the actual executor before use. If Node or command access is `
      + `unavailable, report the blocked operation; do not install dependencies or change permissions automatically.\n\n`
      + `The packaged \`scripts/check-cli.mjs\` reports its own process version and executable in `
      + `\`nodeRuntime\`; it cannot verify another agent, host or container. A below-baseline `
      + `result is advisory and does not prove that the operation fails. Use documented equivalent `
      + `fallbacks only when they preserve the requested result.\n`, 'runtime');
    if (host.agentFormat === 'claude-plugin') {
      writeUnique('.claude-plugin/plugin.json', claudePluginManifest(version, pluginName), 'plugin-manifest');
      if (!directory) writeUnique('.claude-plugin/marketplace.json', claudeMarketplaceManifest(), 'marketplace-manifest');
      writeUnique('README.md', hostId === 'claude-cowork'
        ? readFileSync(assertSourcePath('distribution/adapters/claude-cowork/README.md', 'file'))
        : directory
          ? readFileSync(assertSourcePath('distribution/adapters/claude-code/directory-README.md', 'file'))
          : claudePluginReadme(version), 'plugin-readme');
      writeUnique('LICENSE', readFileSync(assertSourcePath('LICENSE', 'file')), 'legal');
      writeUnique('TRADEMARK.md', readFileSync(assertSourcePath('TRADEMARK.md', 'file')), 'legal');
      writeUnique(directory ? DIRECTORY_ICON : 'assets/aikido.png', readFileSync(assertSourcePath('distribution/adapters/claude-code/aikido.png', 'file')), 'plugin-asset');
    }
    if (hostId === 'copilot-vscode') {
      writeUnique('plugin.json', copilotPluginManifest(version), 'plugin-manifest');
    }
    if (hostId === 'codex') {
      writeUnique('README.md', readFileSync(assertSourcePath('distribution/adapters/codex/README.md', 'file')), 'adapter');
    }
    if (hostId === 'kiro-cli') {
      writeUnique('README.md', readFileSync(assertSourcePath('distribution/adapters/kiro-cli/README.md', 'file')), 'adapter');
    }
    if (hostId === 'zoo-code') {
      writeUnique('README.md', readFileSync(assertSourcePath('distribution/adapters/zoo-code/README.md', 'file')), 'adapter');
      writeUnique(
        'adapters/zoo-code/rtk.md',
        readFileSync(assertSourcePath('distribution/adapters/zoo-code/rtk.md', 'file')),
        'adapter',
        '.roo/rules/rtk.md',
        'adapter',
        'three-way',
        'rtk',
      );
    }
    if (['devin', 'cursor', 'opencode', 'amazon-q', 'atx', 'pi', 'hermes'].includes(hostId)) {
      writeUnique('README.md', readFileSync(assertSourcePath(`distribution/adapters/${hostId}/README.md`, 'file')), 'adapter');
    }
    if (hostId === 'antigravity') {
      writeUnique('README.md', readFileSync(assertSourcePath('distribution/adapters/antigravity/README.md', 'file')), 'adapter');
    }

    if (host.packaging === 'bundles') {
      const bundled = buildBundles({
        catalog, hostId, host, version, repo: REPO,
        helpers: {
          appliesToHost, assertSourcePath, listFiles, packageSkillImports, closeSharedModules,
          planValidationModules: PLAN_VALIDATION_MODULES,
        },
      });
      writeUnique('README.md', readFileSync(assertSourcePath(`distribution/adapters/${hostId}/README.md`, 'file')), 'adapter');
      writeUnique('LICENSE', readFileSync(assertSourcePath('LICENSE', 'file')), 'legal');
      writeUnique('command-map.md', bundled.commandMap, 'adapter');
      writeUnique('manifest.json', bundleManifest(version, hostId, bundled.skills), 'plugin-manifest');
      writeUnique('evals.json', bundled.evals, 'adapter');
      for (const output of bundled.outputs) writeUnique(output.path, output.contents, 'system-skill');
    }
    const commandPaths = new Set();
    for (const command of ['bundles', 'rules', 'skills'].includes(host.packaging) ? [] : catalog.commands) {
      if (!appliesToHost(command, hostId)) continue;
      let target;
      let contents;
      if (host.commandDelivery === 'native-command') {
        target = `${host.commandTarget}/${command.name}${host.commandSuffix}`;
        const sourceText = readFileSync(assertSourcePath(command.source, 'file'), 'utf8');
        contents = host.agentFormat === 'claude-plugin'
          ? claudePluginCommand(command, sourceText, pluginName)
          : nativeCommandWrapper(command, sourceText);
      } else if (host.commandDelivery === 'native-prompt' || host.commandDelivery === 'native-plugin-prompt') {
        target = `${host.commandTarget}/${command.name}${host.commandSuffix}`;
        contents = canonicalCommandWrapper(command, readFileSync(assertSourcePath(command.source, 'file'), 'utf8'));
      } else if (host.commandDelivery === 'native-skill-command' || host.commandDelivery === 'fallback-skill') {
        target = `${host.commandTarget}/${command.name}/SKILL.md`;
        contents = explicitSkill(host.workspace?.commands, canonicalCommandWrapper(
          command,
          readFileSync(assertSourcePath(command.source, 'file'), 'utf8'),
          hostId === 'codex' ? `$${command.name}` : undefined,
        ));
      }
      if (!target) continue;
      if (commandPaths.has(target)) throw new Error(`${hostId}: duplicate generated target ${target}`);
      commandPaths.add(target);
      writeUnique(
        target,
        hostId === 'claude-cowork' ? coworkWrapper(contents) : contents,
        'command',
        host.projectCommandFiles ? target : null,
        'adapter',
        'three-way',
      );
    }

    if (host.systemSkillTarget && host.packaging !== 'bundles') {
      if (host.entrySkill) {
        const target = `${host.systemSkillTarget}/${host.entrySkill.name}/SKILL.md`;
        writeUnique(target, readFileSync(assertSourcePath(host.entrySkill.source, 'file')), 'adapter', target, 'adapter', 'three-way');
        writeUnique(`adapters/${hostId}/${host.entrySkill.name}.md`, readFileSync(assertSourcePath(host.entrySkill.source, 'file')), 'adapter');
      }
      for (const skill of hostSkills(catalog, host)) {
        const source = assertSourcePath(skill.source, 'directory');
        const shared = new Map();
        if (skill.name === 'search' || skill.name === 'analyse') {
          for (const [destination, dependency] of PLAN_VALIDATION_MODULES) shared.set(destination, dependency);
        }
        for (const file of listFiles(source).filter(isShipped)) {
          const suffix = relative(source, file).split(sep).join('/');
          if (directory && suffix !== 'SKILL.md') continue;
          const target = `${host.systemSkillTarget}/${skill.name}/${suffix}`;
          const contents = packageSkillImports(readFileSync(file), suffix, shared);
          let skillContents = ['claude-code', 'copilot-vscode', 'copilot-github', 'codex', 'kiro-cli', 'antigravity', 'claude-cowork', 'zoo-code', 'devin', 'cursor', 'opencode', 'atx', 'pi', 'hermes'].includes(hostId) && suffix === 'SKILL.md'
            ? portableSkill(skill, contents.toString('utf8'))
            : contents;
          if (host.projectSystemSkillFiles && suffix.endsWith('.md')) {
            skillContents = rebaseMarkdownLinks(
              skillContents.toString('utf8'),
              `${skill.source}/${suffix}`,
              target,
              skill.source,
            );
          }
          if (suffix === 'SKILL.md') {
            if (!host.projectSystemSkillFiles && !directory) {
              skillContents = localizeContract(skillContents.toString('utf8'), '../orchestrator/contract.schema.json',
                contractTarget(listFiles(source).map((path) => relative(source, path).split(sep).join('/'))));
            }
          }
          if (host.agentFormat === 'claude-plugin' && suffix === 'SKILL.md') {
            skillContents = claudePluginSkill(skill, skillContents.toString('utf8'));
            if (hostId === 'claude-cowork') skillContents = coworkWrapper(skillContents);
            if (directory) {
              skillContents = directorySkill(skill, skillContents, (path) => payload.some((entry) => (
                entry.path === path || entry.path.startsWith(`${path}/`))));
            }
          }
          writeUnique(
            target,
            skillContents,
            'system-skill',
            host.projectSystemSkillFiles ? target : null,
            'adapter',
            'three-way',
          );
        }
        if (directory) continue;
        if (!host.projectSystemSkillFiles && !existsSync(join(source, 'contract.schema.json'))) {
          shared.set(CONTRACT_TARGET, CONTRACT_SOURCE);
        }
        closeSharedModules(shared);
        for (const [destination, dependency] of shared) {
          const target = `${host.systemSkillTarget}/${skill.name}/${destination}`;
          writeUnique(target, readFileSync(assertSourcePath(dependency, 'file')),
            'system-skill', host.projectSystemSkillFiles ? target : null, 'adapter', 'three-way');
        }
      }
    }
    if (host.agentFormat) {
      const profiles = catalog.agents.map((agent) => agentProfile(agent));
      if (host.agentFormat === 'roomodes') {
        writeUnique(
          host.agentTarget,
          rooModes(profiles),
          'agent-configuration',
          host.projectAgentFiles ? host.agentTarget : null,
          'adapter',
          'three-way',
        );
      } else {
        const suffix = { codex: '.toml', copilot: '.agent.md' }[host.agentFormat] ?? '.md';
        for (const profile of profiles) {
          const target = `${host.agentTarget}/${profile.name}${suffix}`;
          const contents = agentWrapper(host.agentFormat, profile, profiles);
          writeUnique(
            target,
            hostId === 'claude-cowork' ? coworkWrapper(contents) : contents,
            'agent',
            host.projectAgentFiles ? target : null,
            'adapter',
            'three-way',
          );
        }
      }
    }
    outputFiles.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    projectFiles.sort((a, b) => (a.target < b.target ? -1 : a.target > b.target ? 1 : 0));
    const packageManifest = {
      schemaVersion: 1,
      host: hostId,
      ...(directory ? { pluginName } : {}),
      qualification: host.qualification,
      version,
      runtimeContract: 1,
      hostSync: 1,
      sourceRevision,
      source,
      commandDelivery: host.commandDelivery,
      files: outputFiles,
      payloadFiles,
      projectFiles,
      agentFormat: host.agentFormat,
      agentCount: catalog.agents.length,
    };
    writeUnique('package-manifest.json', `${JSON.stringify(packageManifest, null, 2)}\n`);
    reports.push({
      host: hostId,
      status: host.qualification,
      generated: true,
      commandDelivery: host.commandDelivery,
      fileCount: outputFiles.length,
      agentFormat: host.agentFormat,
      agentCount: catalog.agents.length,
    });
  }
  const report = { schemaVersion: 1, sourceRevision, hosts: reports };
  if (!directory) writeOutput(outputRoot, 'build-report.json', `${JSON.stringify(report, null, 2)}\n`, []);
  return report;
}

function parseArgs(argv) {
  const parsed = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith('--') || !argv[i + 1]) throw new Error(`Expected --out <directory> or --revision <value>`);
    if (Object.hasOwn(parsed, key)) throw new Error(`Duplicate argument: ${key}`);
    parsed[key] = argv[i + 1];
    i += 1;
  }
  if (!parsed['--out']) throw new Error('--out is required');
  return parsed;
}

function isCli() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isCli()) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const report = buildDistribution({
      outDir: resolve(options['--out']),
      sourceRevision: options['--revision'] ?? 'uncommitted',
      ...(options['--version'] ? { version: options['--version'] } : {}),
      ...(options['--plugin'] ? { pluginName: options['--plugin'] } : {}),
    });
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`Distribution build failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}
