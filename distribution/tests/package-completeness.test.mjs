import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { applyBootstrap, planBootstrap } from '../lib/bootstrap-plan.mjs';
import { buildDistribution } from '../scripts/build.mjs';

// A distribution is complete when nothing it ships points to a file it does not ship.
const posix = (path) => path.split(sep).join('/');
const files = (dir) => readdirSync(dir, { withFileTypes: true })
  .flatMap((entry) => (entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]));
const IMPORT = /(?:\bfrom\s+|\bimport\s*\(?\s*)(['"])(\.{1,2}\/[^'"$]+)\1/g;
const MODULE_URL = /new URL\(\s*(['"])(\.{1,2}\/[^'"$]+)\1\s*,\s*import\.meta\.url/g;
const LINK = /\]\(([^)\s#]+)(?:#[^)]*)?\)/g;
const isExample = (link) => /^[a-z][a-z0-9+.-]*:|^[<{$/]|\.\.\.|…/i.test(link);

let root;
let hosts;
before(() => {
  root = mkdtempSync(join(tmpdir(), 'aikido-complete-'));
  hosts = buildDistribution({ outDir: join(root, 'packages') }).hosts.filter((host) => host.generated).map((host) => host.host);
});
after(() => rmSync(root, { recursive: true, force: true }));

test('every package ships its modules with all they load, and no repository test', () => {
  const missing = [];
  for (const host of hosts) {
    const base = join(root, 'packages', host);
    for (const file of files(base)) {
      const name = `${host}/${posix(relative(base, file))}`;
      if (name.endsWith('.test.mjs')) missing.push(`${name}: repository test shipped`);
      if (!name.endsWith('.mjs')) continue;
      const text = readFileSync(file, 'utf8');
      for (const pattern of [IMPORT, MODULE_URL]) for (const [, , target] of text.matchAll(pattern)) {
        if (!existsSync(join(dirname(file), target))) missing.push(`${name} -> ${target}`);
      }
    }
  }
  assert.ok(hosts.length > 0);
  assert.deepEqual(missing, []);
});

for (const mode of ['STANDARD', 'LIGHT', 'UNSET']) {
  test(`a ${mode} project installed from each package has no link to a missing file`, () => {
    const broken = [];
    for (const host of hosts) {
      const project = join(root, `${host}-${mode}`);
      mkdirSync(project);
      const options = { root: project, packageRoot: join(root, 'packages', host), mode, projectName: 'Sample' };
      applyBootstrap({ ...options, expectedPlanId: planBootstrap(options).planId });
      for (const file of files(project)) {
        const name = posix(relative(project, file));
        // .aikido/state holds reference copies for three-way merges, not documents to navigate.
        if (!name.endsWith('.md') || name.startsWith('.aikido/state/')) continue;
        const text = readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
        for (const [, link] of text.matchAll(LINK)) {
          if (!isExample(link) && !existsSync(join(dirname(file), decodeURI(link)))) broken.push(`${host}/${name} -> ${link}`);
        }
      }
    }
    assert.deepEqual([...new Set(broken)], []);
  });
}
