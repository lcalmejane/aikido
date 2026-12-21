import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shortDescription } from './tools.mjs';

const CATALOG_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', 'catalog.json');

export function loadCatalog(path = CATALOG_PATH) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

// The canonical sources sit beside the catalog in the repository and under payload/ in a package.
function describe(source) {
  for (const base of ['..', 'payload']) {
    try { return shortDescription(readFileSync(join(dirname(CATALOG_PATH), base, source), 'utf8')); } catch { /* other layout */ }
  }
  return '';
}

const HOST_LABELS = {
  'claude-code': 'Claude Code',
  'claude-cowork': 'Claude Cowork',
  'copilot-vscode': 'VS Code/Copilot',
  'copilot-github': 'GitHub Copilot',
  codex: 'Codex',
  'kiro-cli': 'Kiro CLI',
  'zoo-code': 'Zoo Code',
  devin: 'Devin (Desktop, formerly Windsurf; CLI)',
  cursor: 'Cursor (Grok Build)',
  opencode: 'OpenCode',
  'amazon-q': 'Amazon Q Developer',
  atx: 'AWS Transform (atx)',
  pi: 'Pi',
  hermes: 'Hermes Agent',
  antigravity: 'Antigravity',
  'copilot-cowork': 'Copilot Cowork',
};

// K1: a command header declares `hosts: all`, `hosts: all !<host> ...` or `hosts: <host>, <host>`.
// The catalog mirrors it as an optional `hosts` array (absent = all), checked against the header by the build.
export function parseHostsField(value) {
  const tokens = String(value ?? '').split(/[\s,]+/).filter(Boolean);
  if (!tokens.length) throw new Error('hosts: must name at least one host or all');
  return tokens;
}

export const hostSkills = (catalog, host) => (catalog.systemSkills ?? []).filter(({ name }) => !host.systemSkills || host.systemSkills.includes(name));

export function appliesToHost(item, hostId) {
  const tokens = item?.hosts ?? ['all'];
  if (tokens.includes(`!${hostId}`)) return false;
  return tokens.includes('all') || tokens.includes(hostId);
}

function commandInvocation(name, hostId, delivery) {
  if (delivery === 'bundled-skill') return `ask for \`${name}\` in plain words (bundled Skill)`;
  if (hostId === 'copilot-github') return `ask Copilot to use the \`${name}\` Skill`;
  if (delivery === 'entry-skill') return 'not available (Skills only)';
  if (delivery === 'rule-file') return `ask to run \`${name}\` (project rule)`;
  if (hostId === 'codex') return `\`$${name}\` (Skill; also available in \`/skills\`)`;
  if (hostId === 'kiro-cli') return `\`/${name}\` (Skill)`;
  // Claude Code lists the workspace command; the plugin adds its own `aikido:` prefix (see the list header).
  const invocation = hostId === 'claude-cowork' ? `/aikido:${name}` : `/${name}`;
  return delivery === 'fallback-skill' ? `${invocation} (Skill)` : invocation;
}

export function renderCatalogEntries(kind, { hosts = [], catalog = loadCatalog() } = {}) {
  if (!['agents', 'commands', 'skills'].includes(kind)) throw new Error(`Unknown catalog list: ${kind}`);
  if (!Array.isArray(hosts)) throw new Error('hosts must be an array');

  const items = kind === 'agents'
    ? catalog.agents
    : kind === 'commands'
      ? catalog.commands
      : catalog.systemSkills;
  if (!Array.isArray(items)) throw new Error(`Catalog is missing ${kind}`);

  const visible = kind === 'commands' && hosts.length
    ? items.filter((item) => hosts.some((hostId) => appliesToHost(item, hostId)))
    : items;
  const rows = visible.map((item) => {
    if (!item || typeof item.name !== 'string' || typeof item.source !== 'string') {
      throw new Error(`Invalid ${kind} catalog entry`);
    }
    const source = kind === 'skills' ? `${item.source}/SKILL.md` : item.source;
    const detail = kind === 'commands'
      ? hosts
        .filter((hostId) => catalog.hosts[hostId]?.enabled && catalog.hosts[hostId].commandDelivery !== 'unverified'
          && appliesToHost(item, hostId))
        .map((hostId) => `${HOST_LABELS[hostId] ?? hostId}: ${commandInvocation(item.name, hostId, catalog.hosts[hostId].commandDelivery)}`)
        .join('; ') || 'Invocation depends on the selected host adapter'
      : kind === 'agents'
        ? describe(source) || 'Canonical role prompt, generated as a native agent for each selected host'
        : describe(source) || 'AI-KIDO system Skill';
    return `- [${item.name}](${source}) — ${detail}`;
  });
  return rows.length ? rows.join('\n') : '_No entries yet._';
}
