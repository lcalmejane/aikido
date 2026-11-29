import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { buildDistribution, KERNEL_ONLY_EXCLUDED } from '../scripts/build.mjs';
import { validateBundles } from '../scripts/bundle-skills.mjs';
import { appliesToHost, loadCatalog, parseHostsField } from '../lib/catalog.mjs';
import { validatePackage } from '../lib/package.mjs';

const catalog = loadCatalog();
const bundles = JSON.parse(readFileSync(new URL('../bundles.json', import.meta.url), 'utf8'));

test('hosts: field filters commands per host', () => {
  assert.deepEqual(parseHostsField('all !copilot-cowork'), ['all', '!copilot-cowork']);
  assert.equal(appliesToHost({ hosts: ['all', '!copilot-cowork'] }, 'copilot-cowork'), false);
  assert.equal(appliesToHost({ hosts: ['all', '!copilot-cowork'] }, 'codex'), true);
  assert.equal(appliesToHost({ hosts: ['claude-code'] }, 'codex'), false);
  assert.equal(appliesToHost({}, 'codex'), true);
});

test('bundles serve every applicable command exactly once', () => {
  assert.deepEqual(validateBundles(bundles, catalog, 'copilot-cowork', appliesToHost), []);
  const broken = structuredClone(bundles);
  broken.bundles[0].commands.push('maj-aikido');
  assert.match(validateBundles(broken, catalog, 'copilot-cowork', appliesToHost).join('\n'), /served by/);
});

test('copilot-cowork package: grouped Skills within budget, manifest, map, isolated runtime', () => {
  const out = mkdtempSync(join(tmpdir(), 'aikido-bundles-'));
  try {
    buildDistribution({ outDir: out });
    const root = join(out, 'copilot-cowork');
    assert.equal(validatePackage(root).valid, true);
    const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
    assert.equal(manifest.skills.length, bundles.bundles.length + 1);
    for (const skill of manifest.skills) {
      assert.ok(skill.files <= 20, skill.name);
      const text = readFileSync(join(root, 'skills', skill.name, 'SKILL.md'), 'utf8');
      assert.match(text, /^  source: "AI-KIDO \d+\.\d+\.\d+ /m, skill.name);
    }
    assert.ok(!readdirSync(join(root, 'skills')).includes('commands'));
    const evals = JSON.parse(readFileSync(join(root, 'evals.json'), 'utf8'));
    for (const skill of manifest.skills) {
      assert.ok(evals.skills[skill.name]?.length > 0, `${skill.name} has no evaluation suite`);
      const text = readFileSync(join(root, 'skills', skill.name, 'SKILL.md'), 'utf8');
      assert.match(text.split('\n---')[0], /Do NOT use/i, `${skill.name} trigger needs a Do NOT use clause`);
    }
    const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory()
      ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));
    for (const file of walk(join(root, 'skills')).filter((path) => path.endsWith('.md'))) {
      const skillDir = join(root, 'skills', relative(join(root, 'skills'), file).split(sep)[0]);
      for (const [, link] of readFileSync(file, 'utf8').matchAll(/\]\((\.{1,2}\/[^)#\s]*)/g)) {
        const target = resolve(dirname(file), link);
        assert.ok(target.startsWith(`${skillDir}${sep}`), `${file} links outside its folder: ${link}`);
      }
    }
    const map = readFileSync(join(root, 'command-map.md'), 'utf8');
    assert.match(map, /\| maj-aikido \| aikido-maj \|/);
    assert.doesNotMatch(map, /\| check-claude \|/);
    const work = join(out, 'work');
    const run = spawnSync(process.execPath, [join(root, 'skills/aikido-maj/runtime.mjs'), 'extract', work], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(readdirSync(join(work, 'scripts')).includes('ending-0-core.mjs'));
    const inside = spawnSync(process.execPath, [join(root, 'skills/aikido-maj/runtime.mjs'), 'extract', join(root, 'skills/aikido-maj/x')], { encoding: 'utf8' });
    assert.notEqual(inside.status, 0);
    const codex = JSON.parse(readFileSync(join(out, 'codex/package-manifest.json'), 'utf8'));
    assert.ok(!codex.files.some((file) => file.path.includes('/check-claude/')));
    const light = codex.payloadFiles.filter((entry) => entry.modes);
    assert.ok(light.length > 0 && light.every((entry) => KERNEL_ONLY_EXCLUDED(entry.target)));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
