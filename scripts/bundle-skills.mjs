// K2/D2/D3/D11: generates the grouped Skills of a host whose packaging is "bundles" (copilot-cowork).
// The core keeps one file per command; distribution/bundles.json only says which Skill serves which
// command. Each Skill folder is self-contained (copies of the command files, never rewritten text),
// carries its version in metadata.source (C6), and stays within the host's file budget per Skill:
// above it, every file but SKILL.md and LICENSE.txt is packed into one runtime.mjs launcher.
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import {
  CONTRACT_HEADING, CONTRACT_SOURCE, CONTRACT_TARGET, contractTarget, localizeContract,
} from '../lib/skill-contract.mjs';

const PACK_ENTRY = 'runtime.mjs';
// Skills written for this distribution (entry Skill, bundles without a system Skill) end with the
// knowledge base's own execution contract, copied verbatim; only its schema link is relocated.
const CONTRACT_REFERENCE = '.aikido/hard_points/system/maj/SKILL.md';

function baseContract(repo) {
  const text = readFileSync(join(repo, CONTRACT_REFERENCE), 'utf8').replace(/\r\n/g, '\n');
  const start = text.indexOf(`\n${CONTRACT_HEADING}\n`);
  if (start < 0) throw new Error(`${CONTRACT_REFERENCE} has no ${CONTRACT_HEADING} section`);
  return localizeContract(text.slice(start + 1).replace(/\s*$/, '\n'), '../orchestrator/contract.schema.json', CONTRACT_TARGET);
}
const KEEP = new Set(['SKILL.md', 'LICENSE.txt', CONTRACT_TARGET, 'contract.schema.json']);

export function loadBundles(repo) {
  return JSON.parse(readFileSync(join(repo, 'distribution/bundles.json'), 'utf8'));
}

function frontmatterField(text, field) {
  const fields = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
  const raw = fields.match(new RegExp(`^${field}:\\s*(.+?)\\s*$`, 'm'))?.[1];
  if (!raw) return null;
  if (raw.startsWith('"')) return JSON.parse(raw);
  return raw.replace(/^'(.*)'$/, '$1');
}

function body(text) {
  const frontmatter = text.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/);
  return (frontmatter ? text.slice(frontmatter[0].length) : text).replace(/^\s+/, '');
}

export function validateBundles(bundles, catalog, hostId, appliesToHost) {
  const errors = [];
  if (bundles?.schemaVersion !== 1 || !Array.isArray(bundles.bundles) || !bundles.entry?.name) {
    return ['bundles.json needs schemaVersion 1, an entry Skill and a bundles array'];
  }
  const names = new Set([bundles.entry.name]);
  const served = new Map();
  for (const bundle of bundles.bundles) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(bundle.name ?? '') || names.has(bundle.name)) {
      errors.push(`invalid or duplicate bundle name: ${bundle.name}`);
    }
    names.add(bundle.name);
    if (!bundle.systemSkill && !bundle.description) errors.push(`${bundle.name}: a bundle without systemSkill needs a description`);
    if (bundle.systemSkill && !catalog.systemSkills.some((skill) => skill.name === bundle.systemSkill)) {
      errors.push(`${bundle.name}: unknown system skill ${bundle.systemSkill}`);
    }
    for (const name of bundle.commands ?? []) {
      if (served.has(name)) errors.push(`${name}: served by ${served.get(name)} and ${bundle.name}`);
      served.set(name, bundle.name);
    }
  }
  for (const skill of catalog.systemSkills) {
    if (bundles.bundles.filter((bundle) => bundle.systemSkill === skill.name).length !== 1) {
      errors.push(`system skill ${skill.name} must belong to exactly one bundle`);
    }
  }
  for (const command of catalog.commands) {
    const applies = appliesToHost(command, hostId);
    if (applies && !served.has(command.name)) errors.push(`${command.name}: no bundle serves it for ${hostId}`);
    if (!applies && served.has(command.name)) errors.push(`${command.name}: not applicable to ${hostId} but bundled`);
    if (!applies && !bundles.notApplicable?.[command.name]) errors.push(`${command.name}: excluded from ${hostId} without a notApplicable reason`);
  }
  for (const name of served.keys()) {
    if (!catalog.commands.some((command) => command.name === name)) errors.push(`unknown bundled command: ${name}`);
  }
  return errors;
}

// D7: a link that leaves the packaged folder points at the project's installed copy instead
// (`.aikido/...`, resolved from the canonical source); links inside the folder are kept.
export function projectLinks(text, sourcePath, folderRoot) {
  return text.replace(/(\]\()(\.{1,2}\/[^)#\s]*)([^)]*\))/g, (match, open, link, rest) => {
    const target = posix.normalize(posix.join(posix.dirname(sourcePath), link));
    if (target === folderRoot || target.startsWith(`${folderRoot}/`)) return match;
    return `${open}${target}${rest}`;
  });
}

// Relative `references/...` links of a command are copied next to it; other links point into the
// project's installed .aikido/ tree and stay unchanged.
function commandReferences(text) {
  return [...new Set([...text.matchAll(/\]\((references\/[^)#\s]+)/g)].map((match) => match[1]))].sort();
}

export function packLauncher(skillName, files) {
  const entries = [...files.entries()].sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([path, contents]) => `  ${JSON.stringify(path)}: ${JSON.stringify(Buffer.from(contents).toString('base64'))},`);
  return `#!/usr/bin/env node
// Generated by distribution/scripts/bundle-skills.mjs: packed files of the ${skillName} Skill.
// Usage: node runtime.mjs extract <work-dir>. Writes only outside this Skill's own folder.
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const FILES = {
${entries.join('\n')}
};

const [command, out] = process.argv.slice(2);
if (command !== 'extract' || !out) {
  process.stderr.write('Usage: node runtime.mjs extract <work-dir>\\n');
  process.exit(2);
}
const self = realpathSync(dirname(fileURLToPath(import.meta.url)));
const root = resolve(out);
let probe = root;
while (!existsSync(probe)) probe = dirname(probe);
const inside = relative(self, join(realpathSync(probe), relative(probe, root)));
if (!inside || (!inside.startsWith('..') && !isAbsolute(inside))) {
  process.stderr.write('Refusing to extract inside the Skill folder; choose a work directory\\n');
  process.exit(1);
}
for (const [path, data] of Object.entries(FILES)) {
  const target = join(root, ...path.split('/'));
  const contents = Buffer.from(data, 'base64');
  if (existsSync(target) && !readFileSync(target).equals(contents)) {
    process.stderr.write(\`Refusing to overwrite a different file: \${path}\\n\`);
    process.exit(1);
  }
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, contents);
}
process.stdout.write(\`\${JSON.stringify({ extracted: root, files: Object.keys(FILES).length })}\\n\`);
`;
}

const PACK_NOTE = '> **Packed Skill.** This host limits the files of a Skill, so the files referenced below are '
  + `packed in \`${PACK_ENTRY}\`. First run \`node <this-skill-folder>/${PACK_ENTRY} extract <work-dir>\` `
  + '(a writable folder outside this Skill), then resolve every relative path from `<work-dir>`.\n\n';

export function buildBundles({
  catalog, hostId, host, version, repo, bundles = loadBundles(repo), helpers,
}) {
  const {
    appliesToHost, assertSourcePath, listFiles, packageSkillImports, closeSharedModules, planValidationModules,
  } = helpers;
  const errors = validateBundles(bundles, catalog, hostId, appliesToHost);
  if (errors.length) throw new Error(`Invalid distribution bundles:\n${errors.join('\n')}`);
  const license = readFileSync(assertSourcePath('LICENSE', 'file'));
  const commands = new Map(catalog.commands.map((command) => [command.name, command]));
  const skills = [];
  const commandMap = [];

  const emit = (name, meta, description, sourceLabel, text, files, sourced = false) => {
    const budget = host.maxFilesPerSkill ?? Infinity;
    let packed = false;
    const schemaLink = contractTarget(files);
    if (schemaLink === CONTRACT_TARGET) files.set(CONTRACT_TARGET, readFileSync(join(repo, CONTRACT_SOURCE)));
    let main = sourced ? text : `${text.replace(/\s*$/, '')}\n\n${baseContract(repo)}`;
    if (files.size + 2 > budget) {
      const inner = new Map([...files].filter(([path]) => !KEEP.has(path)));
      files = new Map([[PACK_ENTRY, packLauncher(name, inner)], ...[...files].filter(([path]) => KEEP.has(path))]);
      main = PACK_NOTE + main;
      packed = true;
    }
    const skillMd = `---\nname: ${name}\ndescription: ${JSON.stringify(description.replace(/\s+/g, ' ').trim())}\n`
      + 'license: MIT (c) 2025-2026 DEDALE-SOFTWARE SAS, see LICENSE.txt\nmetadata:\n'
      + `  category: ${meta.category}\n  icon: ${meta.icon}\n  plugin: aikido\n`
      + `  source: ${JSON.stringify(`AI-KIDO ${version} ${sourceLabel}`)}\n---\n\n${main}`;
    const all = new Map([['SKILL.md', skillMd], ['LICENSE.txt', license], ...files]);
    if (all.size > budget) throw new Error(`${hostId}: ${name} has ${all.size} files, above ${budget}`);
    const scripts = [...all.keys()].some((path) => path.endsWith('.mjs'));
    skills.push({
      name,
      path: `${host.systemSkillTarget}/${name}`,
      files: all.size,
      packed,
      tools: scripts ? ['file-read', 'file-write', 'run-script'] : ['file-read', 'file-write'],
    });
    return [...all].map(([path, contents]) => ({ path: `${host.systemSkillTarget}/${name}/${path}`, contents }));
  };

  const outputs = [];
  for (const bundle of bundles.bundles) {
    const files = new Map();
    let description = bundle.description;
    let text = '';
    if (bundle.systemSkill) {
      const skill = catalog.systemSkills.find((item) => item.name === bundle.systemSkill);
      const source = assertSourcePath(skill.source, 'directory');
      const shared = new Map();
      if (skill.name === 'search' || skill.name === 'analyse') {
        for (const [destination, dependency] of planValidationModules) shared.set(destination, dependency);
      }
      for (const file of listFiles(source).filter((path) => !path.endsWith('.test.mjs'))) {
        const suffix = file.slice(source.length + 1).split(/[\\/]/).join('/');
        const contents = packageSkillImports(readFileSync(file), suffix, shared);
        if (suffix === 'SKILL.md') {
          const sourceText = contents.toString('utf8');
          description ??= frontmatterField(sourceText, 'description') ?? `AI-KIDO ${skill.name} system skill.`;
          text = localizeContract(projectLinks(body(sourceText), `${skill.source}/SKILL.md`, skill.source), CONTRACT_SOURCE,
            existsSync(join(source, 'contract.schema.json')) ? 'contract.schema.json' : CONTRACT_TARGET);
        } else if (suffix.endsWith('.md')) {
          files.set(suffix, projectLinks(contents.toString('utf8'), `${skill.source}/${suffix}`, skill.source));
        } else files.set(suffix, contents);
      }
      closeSharedModules(shared);
      for (const [destination, dependency] of shared) files.set(destination, readFileSync(assertSourcePath(dependency, 'file')));
    } else {
      text = `# ${bundle.name}\n\nServes the AI-KIDO commands listed below. Read the command file and follow it; `
        + 'resolve its links from the project\'s installed `.aikido/hard_points/commands/` folder unless the '
        + 'linked file is bundled here.\n';
    }
    const served = (bundle.commands ?? []).filter((name) => appliesToHost(commands.get(name), hostId));
    if (served.length) {
      text = `${text.replace(/\s*$/, '')}\n\n## AI-KIDO commands served by this Skill\n\n`
        + 'The user asks in plain words; no slash command is typed.\n\n| Command | Purpose |\n|---|---|\n';
      for (const name of served) {
        const command = commands.get(name);
        const commandText = readFileSync(assertSourcePath(command.source, 'file'), 'utf8');
        const purpose = frontmatterField(commandText, 'description') ?? `AI-KIDO ${name} command`;
        const directory = posix.dirname(command.source);
        files.set(`commands/${name}.md`, localizeContract(projectLinks(commandText, command.source, `${directory}/references`),
          CONTRACT_SOURCE, `../${CONTRACT_TARGET}`));
        for (const reference of commandReferences(commandText)) {
          const path = posix.normalize(posix.join(directory, reference));
          files.set(`commands/${reference}`, projectLinks(readFileSync(assertSourcePath(path, 'file'), 'utf8'), path, `${directory}/references`));
        }
        text += `| [${name}](commands/${name}.md) | ${purpose.replaceAll('|', '\\|')} |\n`;
        commandMap.push({ command: name, skill: bundle.name, purpose });
      }
    }
    const label = [bundle.systemSkill ? `system skill ${bundle.systemSkill}` : null,
      served.length ? `commands ${served.join(', ')}` : null].filter(Boolean).join('; ');
    outputs.push(...emit(bundle.name, bundle, description, label, text, files, Boolean(bundle.systemSkill)));
  }

  commandMap.sort((a, b) => (a.command < b.command ? -1 : 1));
  const excluded = catalog.commands.filter((command) => !appliesToHost(command, hostId));
  const map = `# AI-KIDO commands and the Skill serving each (${hostId})\n\n`
    + 'Generated from `distribution/bundles.json`. The user asks in plain words; the Skill below is used.\n\n'
    + '| AI-KIDO command | Skill | Purpose |\n|---|---|---|\n'
    + commandMap.map((row) => `| ${row.command} | ${row.skill} | ${row.purpose.replaceAll('|', '\\|')} |`).join('\n')
    + (excluded.length ? `\n\nNot delivered here:\n\n${excluded.map((command) => `- ${command.name}: ${bundles.notApplicable[command.name]}`).join('\n')}` : '')
    + '\n';
  const table = '   | Skill | Serves |\n   |---|---|\n' + bundles.bundles
    .map((bundle) => `   | ${bundle.name} | ${[bundle.systemSkill ? `system skill ${bundle.systemSkill}` : null,
      ...(bundle.commands ?? []).filter((name) => appliesToHost(commands.get(name), hostId))].filter(Boolean).join(', ')} |`)
    .join('\n');
  const entryText = readFileSync(assertSourcePath(`distribution/adapters/${hostId}/${bundles.entry.name}.md`, 'file'), 'utf8')
    .replace('{{SKILL_TABLE}}', table);
  outputs.unshift(...emit(bundles.entry.name, bundles.entry, bundles.entry.description,
    'AGENTS.md entry and command map', entryText, new Map([['references/command-map.md', map]])));
  skills.sort((a, b) => (a.name < b.name ? -1 : 1));
  // D4: each grouped Skill is evaluated by the suites of what it serves (distribution/evals/baseline).
  const suite = (id) => existsSync(join(repo, 'distribution/evals/baseline', `${id}.json`));
  const evaluations = Object.fromEntries([
    [bundles.entry.name, ['agent-agent-aikido-helper'].filter(suite)],
    ...bundles.bundles.map((bundle) => [bundle.name, [
      ...(bundle.systemSkill ? [`skill-${bundle.systemSkill}`] : []),
      ...(bundle.commands ?? []).filter((name) => appliesToHost(commands.get(name), hostId)).map((name) => `command-${name}`),
    ].filter(suite)]),
  ].sort(([a], [b]) => (a < b ? -1 : 1)));
  const evals = `${JSON.stringify({
    schemaVersion: 1,
    host: hostId,
    suites: 'distribution/evals/baseline/<id>.json',
    skills: evaluations,
    trustAndSafety: [
      'every Skill description states when not to use it (Do NOT use)',
      'no script writes into its own Skill folder (packed runtime refuses it)',
      'destructive commands keep their preview and plan-ID confirmation (copied verbatim)',
      'no Skill depends on network access or on another Skill folder',
    ],
  }, null, 2)}\n`;
  return { outputs, skills, commandMap: map, evals };
}

export function bundleManifest(version, hostId, skills) {
  return `${JSON.stringify({
    schemaVersion: 1,
    name: 'aikido',
    version,
    host: hostId,
    description: 'AI-KIDO Memory Bank method as grouped Skills.',
    license: 'MIT',
    tools: [...new Set(skills.flatMap((skill) => skill.tools))].sort(),
    skills,
  }, null, 2)}\n`;
}
