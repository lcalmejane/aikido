import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// C10: a skill that relies on RTK or Kimono says how it reports them when absent.
const system = join(dirname(fileURLToPath(import.meta.url)), '..');

test('skills relying on RTK or Kimono report OFF/unknown with a reason', () => {
  const missing = [];
  for (const dir of readdirSync(system)) {
    const file = join(system, dir, 'SKILL.md');
    if (!existsSync(file)) continue;
    const text = readFileSync(file, 'utf8');
    if ((text.match(/\b(RTK|Kimono)\b/g) ?? []).length < 2) continue;
    if (!/\b(OFF|unknown)\b[\s\S]{0,80}?reason/i.test(text)) missing.push(dir);
  }
  assert.deepEqual(missing, []);
});
