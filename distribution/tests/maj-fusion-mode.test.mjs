import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../.aikido/hard_points/system/maj/scripts/ending-0-ask-llm-capability.mjs', import.meta.url));

test('merge mode is the only stdout and accepts French and English answers', () => {
  for (const [input, expected] of [['oui\n', 'INTELLIGENT\n'],
    ['non\n2\n', 'SKIP\n'], ['n\n3\n', 'MANUAL_LATER\n']]) {
    const result = spawnSync(process.execPath, [script], { input, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, expected);
    assert.notEqual(result.stderr, '');
  }
});

test('invalid answers and incomplete input fail without selecting a mode', () => {
  for (const input of ['', 'maybe\n', 'no\n', 'no\n1\n', 'no\n4\n']) {
    const result = spawnSync(process.execPath, [script], { input, encoding: 'utf8' });
    assert.equal(result.status, 1, input);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Merge mode selection failed/);
  }
});

test('historical 1.3.x migration plans are purged and no route points to them (O4)', () => {
  const plans = new URL('../../.aikido/hard_points/system/maj/plans/', import.meta.url);
  assert.deepEqual(readdirSync(plans).filter((name) => /^plan-V/.test(name)), []);
  assert.doesNotMatch(readFileSync(new URL('release-index.md', plans), 'utf8'), /plan-V\d/);
});
