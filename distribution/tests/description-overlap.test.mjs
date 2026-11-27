import assert from 'node:assert/strict';
import { test } from 'node:test';
import { descriptionOverlaps } from '../scripts/description-overlap.mjs';

test('reports candidate shared words and unparsed descriptions without claiming conflicts', () => {
  const report = descriptionOverlaps([
    { path: 'a', kind: 'skill', description: 'Search project source files', descriptionStatus: 'parsed' },
    { path: 'b', kind: 'command', description: 'Search source files for updates', descriptionStatus: 'parsed' },
    { path: 'c', kind: 'agent', description: null, descriptionStatus: 'multiline-not-parsed' },
    { path: 'd', kind: 'hard-point', description: 'Search source files', descriptionStatus: 'parsed' },
  ]);
  assert.deepEqual(report.candidates, [{ left: 'a', right: 'b', common: ['files', 'search', 'source'] }]);
  assert.deepEqual(report.missing, [{ path: 'c', reason: 'multiline-not-parsed' }]);
  assert.ok(report.limitations.includes('shared-words-do-not-prove-a-semantic-conflict'));
  assert.throws(() => descriptionOverlaps([], 0), /positive integer/);
});
