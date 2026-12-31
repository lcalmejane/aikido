// tools.md: what this project can count on beyond the host's native tools. Written by init, update, sync and
// /check-cli, read by agents before they choose how to work. Three managed blocks: the modules discovered (kept as they
// are when nothing new is known), the project topology and the Skills installed beside the catalog. Text outside them belongs to the user.
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { detectRtk } from './features.mjs';
import { findBlock, upsertBlock } from './managed-blocks.mjs';
import { projectTopology, topologySection } from './topology.mjs';

export { projectTopology };

export const TOOLS_PATH = 'tools.md';
export const KIMONO_SKILL = 'kimono-search';
const KIMONO_SCRIPT = 'scripts/kimono.mjs';
const SYSTEM = '.aikido/hard_points/system';
const INTERNAL = new Set(['plan-validation', 'host-sync', 'skill-manage']);

// Project files only: a personal configuration must never end up in a versioned file.
const MCP_FILES = [
  ['.mcp.json', 'mcpServers'], ['.vscode/mcp.json', 'servers'], ['.cursor/mcp.json', 'mcpServers'],
  ['.kiro/settings/mcp.json', 'mcpServers'], ['.roo/mcp.json', 'mcpServers'], ['.amazonq/mcp.json', 'mcpServers'],
];
const SERVER_NAME = /^[A-Za-z0-9_. -]{1,64}$/;

const HEADER = `# Tools and Skills of this project

> Discovered by AI-KIDO (\`aikido init\`, \`update\`, \`sync\`, \`/check-cli\`). Edit outside the managed blocks.
> Use what is listed here **before** native equivalents. A tool your session does not expose is simply not available:
> use the native one, without searching for it.
`;

function readText(root, path) {
  let current = resolve(root);
  for (const part of path.split('/')) {
    current = join(current, part);
    const info = lstatSync(current, { throwIfNoEntry: false });
    if (!info || info.isSymbolicLink()) return null;
  }
  return lstatSync(current).isFile() ? readFileSync(current, 'utf8') : null;
}

/** Names of the MCP servers the project declares. Only the names are kept: never an address, header or variable. */
export function declaredServers(root) {
  const names = new Set();
  for (const [path, key] of MCP_FILES) {
    const text = readText(root, path);
    if (text === null) continue;
    let servers;
    try { servers = JSON.parse(text)?.[key]; } catch { continue; } // a file with comments or errors is the host's concern
    if (!servers || typeof servers !== 'object' || Array.isArray(servers)) continue;
    for (const name of Object.keys(servers)) if (SERVER_NAME.test(name)) names.add(name);
  }
  return [...names].sort();
}

// Project topology: one implementation, shared with the project's freshness script (system/structure/scripts/).

const firstSentence = (text) => /^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;

/** One-line description of a command, agent or Skill, without the surrounding quotes of its front matter. */
export function shortDescription(text) {
  const value = /^---\r?\n[\s\S]*?^description:\s*(.*?)\s*$[\s\S]*?^---\s*$/m.exec(text ?? '')?.[1] ?? '';
  return firstSentence(value.replace(/^(["'])(.*)\1$/, '$2').replace(/\\"/g, '"')).trim();
}

/** Skills installed in the project beside those of the catalog (skill-manage, /create-skill). */
export function installedSkills(root, catalog) {
  const known = new Set(catalog.systemSkills.map(({ name }) => name));
  let entries = [];
  try { entries = readdirSync(join(root, SYSTEM), { withFileTypes: true }); } catch { return []; }
  return entries.filter((entry) => entry.isDirectory() && !known.has(entry.name) && !entry.name.startsWith('.') && !INTERNAL.has(entry.name))
    .map(({ name }) => ({ name, path: `${SYSTEM}/${name}/SKILL.md` }))
    .filter(({ path }) => existsSync(join(root, path)))
    .map((skill) => ({ ...skill, description: shortDescription(readText(root, skill.path)),
      ...(skill.name === KIMONO_SKILL ? { commands: readText(root, skill.path.replace(/SKILL\.md$/, KIMONO_SCRIPT)) !== null } : {}) }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** With the Skill, one shell command does several calls and no tool description has to be loaded. */
const kimonoCommands = ({ name, path }) => {
  const run = `node ${path.replace(/SKILL\.md$/, KIMONO_SCRIPT)}`;
  return `### Kimono: search and read by command, in batches

It replaces \`grep\`, \`find\`, \`ls -R\`, \`head\`, \`cat\` and file-by-file reading, from the first call. Run it in the shell from
the project root: nothing to load, no MCP tool needed. Always type the whole
line, never through a shell variable:

\`${run} <command> ...\`

| You need | \`<command> ...\` |
|---|---|
| Where things live, several questions at once | \`find "question \\| code words" "question 2 \\| code words"\` |
| The same, with the best passage of each | \`find ... --read\` |
| Every use of exact names, complete list | \`uses name1 name2\` |
| Every line of a given shape | \`lines "^export const" --in src/api\` |
| Role and public symbols of every file of a folder | \`map src/api src/store\` |
| Passages of many files | \`read src/a.ts:10-60 src/b.ts src/c.ts:1-30\` |
| What depends on a file | \`impact src/a.ts\` |

- Put all the questions in **one** \`find\`: each one **as the request words it, in its language**, then a bar, then the names
  the code would use. Both halves matter: the first matches comments, the second matches names.
- Search the **whole project** first. \`--in src ui\` limits \`find\`, \`uses\` and \`lines\`: only for folders whose content you
  have seen. Before answering that something does not exist, search again without \`--in\`.
- \`map\` is enough to describe, document or discover a folder (it shows exactly what each file exports): read a file only
  when its line leaves a doubt.
- One or two commands answer most questions: stop searching once the evidence is there.

If the command cannot reach the server, use the MCP tools: [${name}](${path}).`;
};

function kimonoSection(prefix, { skill }) {
  if (skill?.commands) return kimonoCommands(skill);
  const name = (tool) => `${prefix}${tool}`;
  const load = ['aikido_search', 'aikido_file', 'aikido_structure', 'aikido_graph'].map(name);
  return `### Kimono: search and read by meaning, in batches

It replaces \`grep\`, \`find\`, \`ls -R\`, \`head\`, \`cat\` and file-by-file reading, from the first call. The whole project is indexed.

1. **Load once.** If these tools are only listed by name, load them in one call first (Claude Code: \`ToolSearch\` with
   \`select:${load.join(',')}\`).
2. **Search everything in ONE call**: \`${name('aikido_search')}\` with \`queries: [...]\` (1-20).
   - A role or a behaviour: \`mode: "hybrid"\`, \`limit: 5\`, and **two queries per question**: the sentence itself, then the
     words the code would use (file, function or type names, in the language of the code).
   - A known name: \`mode: "literal"\`, \`limit: 100\`: every file and line, complete unless \`truncated\`.
   - Search the whole project first; \`pathPrefix\` only for a folder whose content you have seen. Keep the default compact answer (paths and lines): no \`detail: "excerpts"\` on a wide scope.
3. **Read everything in ONE call**: \`${name('aikido_file')}\` with \`operation: "ranges"\`,
   \`ranges: [{path, startLine, endLine}, ...]\` (1-50), only the useful lines of every file found.
4. **Discover folders** (to describe, review or document them): \`${name('aikido_structure')}\` \`{path, format: "text"}\`, then ONE
   \`${name('aikido_search')}\` \`{queries: ["^export "], mode: "regex", pathPrefix, limit: 100}\` for the public names (adapt the
   pattern to the language), then ONE \`ranges\` call with the first lines of every file and those names.
5. **Know before changing**: \`${name('aikido_file')}\` \`{operation: "outline", path}\` lists the symbols of a file;
   \`${name('aikido_graph')}\` \`{operation: "impact", path}\` lists what a change breaks.

Two or three calls answer most questions: stop searching once the evidence is there.${skill ? `
More recipes: [${skill.name}](${skill.path}).` : ''}`;
}

const RTK_SECTION = `### RTK: shorter command output

Prefix commands whose output nobody parses: \`rtk git status\`, \`rtk npm test\`. Never on output read by a program.`;

const otherSection = (servers) => `### Other modules declared by the project

${servers.map((name) => `- \`${name}\` (MCP): its tools are named after it; read their descriptions before doing the same work by hand.`).join('\n')}`;

const CONTEXT_POLICY = '.aikido/hard_points/concepts/task-preparation.md#context-is-bought-once';

/** What the modules found change in a delegation; the rule itself stays in the hard point. */
const contextSection = (found, skill) => `### Before delegating or starting a card

Choose the context each agent receives: [Context is bought once](${CONTEXT_POLICY}).${[
  found.kimono && !skill?.commands && `Kimono: one \`${found.kimono}aikido_snapshot\`, its \`snapshotId\` in every brief.`,
  found.others.some((name) => /tameshigiri|^tam$/i.test(name)) && 'Test bench: replay only what the change touches.',
].filter(Boolean).map((line, index) => `${index ? '' : '\n'}\n- ${line}`).join('')}`;

/**
 * What the installation can see. `inventory`: the exact tool names given by the calling agent (AIKIDO_TOOLS), the best
 * evidence; otherwise the servers declared by the project. Nothing is contacted and no secret is read.
 */
export function discoverTools(root, { env = process.env, kimono } = {}) {
  const servers = declaredServers(root);
  const isKimono = (name) => /kimono|ai-?kido/i.test(name);
  const declared = servers.find(isKimono);
  const prefix = kimono?.tools ? kimono.tools.aikido_search.slice(0, -'aikido_search'.length)
    : kimono?.status !== 'unavailable' && declared ? `mcp__${declared.replace(/[^A-Za-z0-9_-]/g, '_')}__` : null;
  let rtk = false;
  try { rtk = detectRtk(env) === 'ON'; } catch { /* a broken rtk is not a tool to recommend */ }
  return { known: kimono?.status !== 'unknown' || servers.length > 0, kimono: prefix, rtk, others: servers.filter((name) => !isKimono(name)) };
}

export function planTools(root, { env = process.env, kimono, catalog }) {
  const skills = installedSkills(root, catalog);
  const found = discoverTools(root, { env, kimono });
  const previous = readText(root, TOOLS_PATH);
  const item = { target: TOOLS_PATH, kind: 'tools', found: [...(found.kimono ? ['kimono'] : []), ...(found.rtk ? ['rtk'] : []), ...found.others], skills: skills.map(({ name }) => name),
    ...(found.kimono && !skills.some(({ name }) => name === KIMONO_SKILL) ? { suggestedSkills: [KIMONO_SKILL] } : {}) };
  if (previous === null && existsSync(join(root, TOOLS_PATH))) return { item: { ...item, action: 'keep-local', reason: 'not a regular file' }, operation: null };
  let text = previous ?? HEADER;
  try {
    if (previous !== null && !findBlock(previous, 'tools', 'html') && !findBlock(previous, 'skills', 'html') && !previous.startsWith('# Tools and Skills')) {
      return { item: { ...item, action: 'keep-local', reason: 'tools.md already exists and is not managed by AI-KIDO' }, operation: null };
    }
    const sections = [
      found.kimono && kimonoSection(found.kimono, { skill: skills.find(({ name }) => name === KIMONO_SKILL) }),
      found.rtk && RTK_SECTION, found.others.length && otherSection(found.others),
    ].filter(Boolean);
    if (found.known || !findBlock(text, 'tools', 'html')) {
      const context = contextSection(found, skills.find(({ name }) => name === KIMONO_SKILL));
      text = upsertBlock(text, 'tools', `## Modules\n\n${sections.join('\n\n') || 'No module discovered: use the native tools of the host, several independent calls per message.'}\n\n${context}`, 'html');
    }
    text = upsertBlock(text, 'topology', topologySection(projectTopology(root)), 'html');
    text = upsertBlock(text, 'skills', `## Installed Skills\n\n${skills.map(({ name, path, description }) => `- [${name}](${path}): ${description || 'installed Skill'}`).join('\n')
      || 'None beside the [AI-KIDO Skills](skills_list.md).'}`, 'html');
  } catch (error) {
    return { item: { ...item, action: 'keep-local', reason: error.message }, operation: null };
  }
  const action = previous === null ? 'create' : previous === text ? 'unchanged' : 'update';
  return {
    item: { ...item, action },
    operation: action === 'unchanged' ? null : {
      target: TOOLS_PATH, content: Buffer.from(text), previous: previous === null ? null : Buffer.from(previous), mode: 0o644, write: true, action: 'write',
    },
  };
}
