import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { copiedRuns, lint, shingles, words } from './copied-rules.mjs';

const rule = 'every document stays under five hundred lines and links back to its parent index with a relative link';

test('copied runs are merged and links or code are ignored', () => {
  const core = shingles(words(rule), 6);
  const runs = copiedRuns(`Intro. ${rule}. Then \`code here\` and more.`, core, 6);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].words, words(rule).length);
  assert.deepEqual(copiedRuns('A different text about search plans only.', core, 6), []);
});

test('lint reports prompts that restate a core rule', t => {
  const root = mkdtempSync(join(tmpdir(), 'aikido-copied-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, '.aikido/hard_points/commands'), { recursive: true });
  writeFileSync(join(root, '.aikido/hard_points/ai-kido.md'), `# Core\n\n${rule}.\n`);
  writeFileSync(join(root, '.aikido/hard_points/commands/copy.md'), `# Copy\n\nRemember: ${rule}.\n`);
  writeFileSync(join(root, '.aikido/hard_points/commands/link.md'), '# Link\n\nSee [the core rule](../ai-kido.md).\n');
  const report = lint(root, 8);
  assert.deepEqual(report.findings.map(item => item.path), ['.aikido/hard_points/commands/copy.md']);
});
