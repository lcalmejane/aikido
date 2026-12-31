import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { loadCatalog, renderCatalogEntries } from '../lib/catalog.mjs';
import { auditCli } from '../lib/check-cli.mjs';
import { detectKimono } from '../lib/features.mjs';
import { declaredServers, discoverTools, installedSkills, planTools, projectTopology, shortDescription } from '../lib/tools.mjs';
import { runTaskCLI } from '../lib/task-store/cli.mjs';

const catalog = loadCatalog();
const env = { PATH: '' };
const inventory = (prefix) => detectKimono({ AIKIDO_TOOLS: JSON.stringify(['snapshot', 'search', 'file'].map((name) => `${prefix}aikido_${name}`)) });
const unknown = detectKimono({});
let root;

const put = (path, text) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };
const plan = (kimono = unknown) => {
  const planned = planTools(root, { env, kimono, catalog });
  if (planned.operation) writeFileSync(join(root, 'tools.md'), planned.operation.content);
  return planned.item;
};
const tools = () => readFileSync(join(root, 'tools.md'), 'utf8');

beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'aikido-tools-'))); });
afterEach(() => rmSync(root, { recursive: true, force: true }));

test('the exact tool names of the inventory reach tools.md, then a second run changes nothing', () => {
  const item = plan(inventory('mcp__search__'));
  assert.equal(item.action, 'create');
  assert.deepEqual(item.found, ['kimono']);
  assert.deepEqual(item.suggestedSkills, ['kimono-search']);
  assert.match(tools(), /select:mcp__search__aikido_search,mcp__search__aikido_file/);
  assert.equal(plan(inventory('mcp__search__')).action, 'unchanged');
});

test('without an inventory, modules come from the project files: names only, never an address or a secret', () => {
  put('.mcp.json', JSON.stringify({ mcpServers: {
    kimono: { type: 'http', url: 'https://private.example/mcp', headers: { Authorization: 'Bearer secret-value' } },
    'issue-tracker': { command: 'run', env: { TOKEN: 'other-secret' } }, 'bad\nname': {},
  } }));
  assert.deepEqual(declaredServers(root), ['issue-tracker', 'kimono']);
  assert.deepEqual(plan().found, ['kimono', 'issue-tracker']);
  assert.match(tools(), /mcp__kimono__aikido_search/);
  assert.match(tools(), /`issue-tracker` \(MCP\)/);
  assert.doesNotMatch(tools(), /private\.example|secret/);
});

test('an unreadable, linked or unknown configuration is ignored', () => {
  put('.mcp.json', '{ // comment');
  put('elsewhere.json', JSON.stringify({ servers: { hidden: {} } }));
  mkdirSync(join(root, '.vscode'));
  symlinkSync(join(root, 'elsewhere.json'), join(root, '.vscode/mcp.json'));
  assert.deepEqual(declaredServers(root), []);
  assert.equal(discoverTools(root, { env, kimono: unknown }).known, false);
  plan();
  assert.match(tools(), /No module discovered/);
});

test('modules already discovered stay when nothing new is known, and go when an inventory shows they are gone', () => {
  plan(inventory('mcp__kimono__'));
  assert.equal(plan(unknown).action, 'unchanged');
  assert.match(tools(), /### Kimono/);
  assert.equal(plan(detectKimono({ AIKIDO_TOOLS: '[]' })).action, 'update');
  assert.doesNotMatch(tools(), /### Kimono/);
});

test('installed Skills are listed with their description and text outside the blocks is kept', () => {
  plan(inventory('mcp__kimono__'));
  writeFileSync(join(root, 'tools.md'), `${tools()}\n## Ours\n\nAsk the team first.\n`);
  put('.aikido/hard_points/system/kimono-search/SKILL.md', '---\nname: kimono-search\ndescription: "Find code by meaning. Do NOT use offline."\n---\n');
  put('.aikido/hard_points/system/search/SKILL.md', '---\nname: search\ndescription: Catalog Skill\n---\n');
  put('.aikido/hard_points/system/.backups/old/SKILL.md', 'x');
  assert.deepEqual(installedSkills(root, catalog).map(({ name }) => name), ['kimono-search']);
  const item = plan(inventory('mcp__kimono__'));
  assert.equal(item.suggestedSkills, undefined);
  assert.match(tools(), /- \[kimono-search\]\(\.aikido\/hard_points\/system\/kimono-search\/SKILL\.md\): Find code by meaning\.\n/);
  assert.match(tools(), /More recipes: \[kimono-search\]/);
  assert.match(tools(), /## Ours\n\nAsk the team first\./);
});

test('the Kimono Skill turns the calls into shell commands, without any tool to load', () => {
  put('.aikido/hard_points/system/kimono-search/SKILL.md', '---\nname: kimono-search\ndescription: Find code.\n---\n');
  put('.aikido/hard_points/system/kimono-search/scripts/kimono.mjs', '');
  plan(inventory('mcp__kimono__'));
  assert.match(tools(), /`node \.aikido\/hard_points\/system\/kimono-search\/scripts\/kimono\.mjs <command> \.\.\.`/);
  for (const command of ['find', 'uses', 'lines', 'map', 'read', 'impact']) assert.match(tools(), new RegExp(`\`${command} `));
  assert.doesNotMatch(tools(), /ToolSearch|mcp__kimono__/);
});

test('a tools.md that belongs to the project is never rewritten', () => {
  put('tools.md', '# My own tools\n');
  const { item, operation } = planTools(root, { env, kimono: inventory('x_'), catalog });
  assert.equal(item.action, 'keep-local');
  assert.equal(operation, null);
});

test('/check-cli writes tools.md on repair, never on a dry run or a plain check', () => {
  put('.mcp.json', '{"mcpServers":{"kimono":{}}}');
  const options = { root, hostId: 'claude-code', env, catalog };
  assert.equal(auditCli(options).tools, undefined);
  assert.equal(auditCli({ ...options, repair: true, dryRun: true }).tools.action, 'create');
  assert.throws(tools, /ENOENT/);
  assert.equal(auditCli({ ...options, repair: true }).tools.action, 'create');
  assert.match(tools(), /### Kimono/);
  assert.equal(auditCli({ ...options, repair: true }).tools.action, 'unchanged');
});

test('lists describe each agent and Skill so that the right one can be chosen', () => {
  assert.equal(shortDescription('---\nname: x\ndescription: "Do this. Do NOT do that."\n---\n'), 'Do this.');
  for (const kind of ['agents', 'skills']) {
    for (const row of renderCatalogEntries(kind).split('\n')) assert.doesNotMatch(row, /Canonical role prompt|AI-KIDO system Skill|— $/, row);
  }
});

test('plan batches: each part starts as soon as what it waits for is finished, nothing written', async () => {
  const run = async (value, ...flags) => {
    put('plan.json', JSON.stringify(value));
    return runTaskCLI(['plan', 'batches', '--file', 'plan.json', ...flags], { cwd: root });
  };
  const plan = { tasks: [
    { key: 'api', touches: ['src/api/**'] }, { key: 'ui', touches: ['ui/**'] },
    { key: 'routes', touches: ['src/api/routes.ts'] }, { key: 'docs', touches: ['docs/**'], dependsOn: ['api', 'ui'] },
  ] };
  const { exitCode, result } = await run(plan);
  assert.equal(exitCode, 0, JSON.stringify(result));
  const starts = answer => Object.fromEntries(answer.starts.map(({ id, after }) => [id, after]));
  assert.deepEqual(starts(result), { api: [], ui: [], routes: ['api'], docs: ['api', 'ui'] }, 'docs does not wait for routes');
  assert.equal(result.parallel, true);
  assert.deepEqual(starts((await run(plan, '--checked-writes')).result), { api: [], ui: [], routes: [], docs: ['api', 'ui'] });
  assert.equal((await run({ tasks: [{ key: 'a', dependsOn: ['b'] }, { key: 'b', dependsOn: ['a'] }] })).exitCode === 0, false);
});

test('the project topology is computed without a model, without the files AI-KIDO writes, and is stable', () => {
  put('package.json', '{}');
  put('packages/core/package.json', '{}');
  put('packages/core/src/a.ts', '');
  put('packages/core/src/b.ts', '');
  put('scripts/run.mjs', '');
  put('.aikido/index.md', '');
  put('AGENTS.md', '');
  const shape = projectTopology(root);
  assert.equal(shape.files, 5);
  assert.equal(shape.size, 'small');
  assert.deepEqual(shape.languages, [['TypeScript', 40], ['JavaScript', 20]]);
  assert.deepEqual(shape.folders, [['packages', 3], ['scripts', 1]]);
  assert.deepEqual(shape.packages, ['npm `.`', 'npm `packages/core`']);
  put('.gemini/settings.json', '{}');
  put('.kiro/agents/a.md', '');
  assert.deepEqual(projectTopology(root), shape);
  plan();
  assert.match(tools(), /## Project topology[\s\S]*\*\*Size\*\*: small, about 5 files[\s\S]*`packages\/` \(3\)/);
  assert.equal(plan().action, 'unchanged');
});

test('tools.md leads to the context policy, with what each module found changes in a brief', () => {
  const policy = '.aikido/hard_points/concepts/task-preparation.md#context-is-bought-once';
  assert.match(readFileSync(policy.split('#')[0], 'utf8'), /^### Context is bought once$/m);
  plan();
  assert.ok(tools().includes(policy));
  assert.doesNotMatch(tools(), /snapshotId|replay only/);
  put('.mcp.json', JSON.stringify({ mcpServers: { kimono: {}, tameshigiri: {} } }));
  plan();
  assert.match(tools(), /`mcp__kimono__aikido_snapshot`, its `snapshotId` in every brief/);
  assert.match(tools(), /replay only what the change touches/);
  assert.equal(plan().action, 'unchanged');
});
