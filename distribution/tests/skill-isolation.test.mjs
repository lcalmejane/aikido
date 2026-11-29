import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { closeSharedModules, packageSkillImports } from '../scripts/build.mjs';
import { loadCatalog } from '../lib/catalog.mjs';

// OP5: every packaged ai-kido skill loads when installed alone in an empty folder.
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const files = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? files(path) : [path];
});

test('each system skill installed alone in an empty folder resolves every relative import (OP5)', () => {
  const root = mkdtempSync(join(tmpdir(), 'aikido-alone-'));
  const failures = [];
  try {
    for (const skill of loadCatalog().systemSkills) {
      const source = join(REPO, skill.source);
      const target = join(root, skill.name, 'skills', skill.name);
      const shared = new Map();
      const modules = [];
      for (const file of files(source)) {
        const suffix = relative(source, file).split(sep).join('/');
        const out = join(target, suffix);
        mkdirSync(dirname(out), { recursive: true });
        writeFileSync(out, packageSkillImports(readFileSync(file), suffix, shared));
        if (suffix.endsWith('.mjs') && !suffix.endsWith('.test.mjs')) modules.push(out);
      }
      for (const [destination, dependency] of closeSharedModules(shared)) {
        const out = join(target, destination);
        mkdirSync(dirname(out), { recursive: true });
        writeFileSync(out, readFileSync(join(REPO, dependency)));
        modules.push(out);
      }
      for (const module of modules) {
        const text = readFileSync(module, 'utf8');
        for (const [, specifier] of text.matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
          if (specifier.includes('${')) continue;
          const resolved = resolve(dirname(module), specifier);
          if (!resolved.startsWith(target + sep) || !existsSync(resolved)) failures.push(`${skill.name}/${relative(target, module)} -> ${specifier}`);
        }
      }
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
  assert.deepEqual(failures, []);
});
