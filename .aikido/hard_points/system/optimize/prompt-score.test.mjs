import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scorePrompt } from './prompt-score.mjs';

test('reports observable signals without claiming semantic validation', () => {
  const score = scorePrompt('---\ndescription: "Do work. Do NOT use for edits."\n---\n'
    + '1. Run `node check.mjs`\n2. Return JSON [schema](contract.schema.json)\n'
    + 'Preview and confirmation. If the tool is missing, stop.\n');
  assert.equal(score.triggering.doNotUseClause, true);
  assert.equal(score.triggering.descriptionCharacters, 30);
  assert.equal(score.clarity.schemaLink, true);
  assert.equal(score.clarity.preparation, false);
  assert.equal(scorePrompt('Write the task profile before the first tool call.').clarity.preparation, true);
  assert.equal(score.safety.previewMentioned, true);
  assert.equal(score.safety.missingToolStopMentioned, true);
  assert.equal(score.scope.singleRole, 'not-evaluated');
  assert.equal(score.automation.method, 'static');
});

test('does not imply missing metadata, confirmations or overlaps are validated', () => {
  const score = scorePrompt('# Simple\nDo work.');
  assert.equal(score.triggering.descriptionPresent, false);
  assert.equal(score.safety.confirmationMentioned, false);
  assert.equal(score.triggering.overlap, 'not-evaluated');
  assert.equal(scorePrompt('---\ndescription: >\n  Long description\n---\n').triggering.descriptionCharacters, null);
});
