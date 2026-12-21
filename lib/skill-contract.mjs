import { posix } from 'node:path';

// The execution contract lives in the knowledge base (every command and system Skill ends with it).
// skillContract() is the text used to write it there once; the build adds no text and only
// relocates the schema link to the copy shipped inside a packaged Skill.
export const CONTRACT_SOURCE = '.aikido/hard_points/system/orchestrator/contract.schema.json';
export const CONTRACT_TARGET = 'references/contract.schema.json';
export const CONTRACT_HEADING = '## Execution contract';

// A Skill installed in the project links the project's canonical schema; a packaged Skill links its own copy.
export function projectContractLink(skillFile) {
  return posix.relative(posix.dirname(skillFile), CONTRACT_SOURCE);
}

export function contractTarget(files) {
  // A Skill that already ships the contract (orchestrator) links its own copy.
  return (files.has?.('contract.schema.json') || files.includes?.('contract.schema.json'))
    ? 'contract.schema.json'
    : CONTRACT_TARGET;
}

export function skillContract(schemaLink = CONTRACT_TARGET) {
  return `${CONTRACT_HEADING}\n\n`
    + '1. Preview every write and apply it only after the user\'s confirmation (with the plan ID when a script gives one).\n'
    + '2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.\n'
    + '3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object '
    + `([contract](${schemaLink})).\n`;
}

// Packaged copies link the schema copied inside the Skill folder instead of the project's tree.
export function localizeContract(text, projectedLink, localLink) {
  return String(text).replaceAll(`](${projectedLink})`, `](${localLink})`);
}

export function appendSkillContract(text, schemaLink = CONTRACT_TARGET) {
  const source = String(text);
  if (source.includes(`\n${CONTRACT_HEADING}\n`)) return source;
  return `${source.replace(/\s*$/, '')}\n\n${skillContract(schemaLink)}`;
}
