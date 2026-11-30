import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitText } from './split.mjs';

test('small input stays a single chunk', () => {
  const result = splitText('# A\n\nshort\n');
  assert.equal(result.split, false);
  assert.deepEqual(result.chunks, [{ index: 0, startLine: 1, endLine: 3, estimatedTokens: 3 }]);
});

test('large input is split into contiguous ranges under the limit, preferably at headings', () => {
  const section = n => [`## Section ${n}`, ...Array.from({ length: 30 }, () => 'x'.repeat(76))].join('\n');
  const text = Array.from({ length: 6 }, (_, n) => section(n)).join('\n') + '\n';
  const { chunks, split } = splitText(text, 1000);
  assert.equal(split, true);
  assert.equal(chunks[0].startLine, 1);
  assert.equal(chunks.at(-1).endLine, 186);
  for (const [i, chunk] of chunks.entries()) {
    assert.ok(chunk.estimatedTokens <= 1000, `chunk ${i}`);
    if (i) assert.equal(chunk.startLine, chunks[i - 1].endLine + 1);
    assert.match(text.split('\n')[chunk.startLine - 1], /^## Section/);
  }
});

test('an oversized single line stays whole and bad limits are refused', () => {
  const { chunks } = splitText('y'.repeat(100) + '\nz\n', 10);
  assert.deepEqual(chunks.map(c => [c.startLine, c.endLine]), [[1, 1], [2, 2]]);
  assert.throws(() => splitText('a', 0), /positive integer/);
  assert.throws(() => splitText(1), /string/);
});
