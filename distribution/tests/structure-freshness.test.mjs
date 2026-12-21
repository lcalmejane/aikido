import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { refreshTopology, staleSettings, topologySection, projectTopology } from '../../.aikido/hard_points/system/structure/scripts/freshness.mjs';

const BEGIN = '<!-- aikido:begin id=topology - managed by AI-KIDO, edit outside this block -->';
const END = '<!-- aikido:end id=topology -->';

function project(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'aikido-freshness-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path, text) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };
  const git = (...args) => spawnSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' }).stdout.trim();
  git('init', '-q');
  return { root, put, git };
}

test('the topology block of tools.md is rewritten only when the shape changes, and only with --write', (t) => {
  const { root, put } = project(t);
  put('src/a.ts', '');
  put('tools.md', `# Tools\n\nmine\n\n${BEGIN}\n${topologySection(projectTopology(root))}\n${END}\n\nalso mine\n`);
  assert.deepEqual(refreshTopology(root, { write: true }), { changed: false, written: false });
  put('src/b.py', '');
  assert.deepEqual(refreshTopology(root), { changed: true, written: false });
  assert.deepEqual(refreshTopology(root, { write: true }), { changed: true, written: true });
  const text = readFileSync(join(root, 'tools.md'), 'utf8');
  assert.match(text, /Python 50 %/);
  assert.match(text, /^mine$[\s\S]*also mine/m);
  put('other/tools.md', '');
  assert.equal(refreshTopology(join(root, 'other')).reason, 'no topology block');
});

test('a settings line is stale when a file it cites changed since the commit the page was checked at', (t) => {
  const { root, put, git } = project(t);
  put('src/server.ts', 'const PORT = 7390;\n');
  put('src/list.ts', 'const LIMIT = 100;\n');
  git('add', '-A'); git('commit', '-qm', 'one');
  const checked = git('rev-parse', 'HEAD');
  put('.aikido/gen/techniques/settings.md', `# Settings\n\n> **Checked at commit**: \`${checked}\`\n\n| Setting | Default | Source |\n|---|---|---|\n| port | 7390 | \`src/server.ts:1\` |\n| page size | 100 | \`src/list.ts\` |\n`);
  put('.aikido/gen/techniques/other.md', '| x | `src/server.ts` |\n');
  assert.deepEqual(staleSettings(root), [{ page: '.aikido/gen/techniques/settings.md', checked, stale: [] }]);
  put('src/server.ts', 'const PORT = 8080;\n');
  assert.deepEqual(staleSettings(root)[0].stale, [{ line: 7, setting: 'port', files: ['src/server.ts'] }]);
  put('.aikido/gen/techniques/settings.md', '> **Checked at commit**: `deadbeef`\n');
  assert.match(staleSettings(root)[0].error, /commit not found/);
});
