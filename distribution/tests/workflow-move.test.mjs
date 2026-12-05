// PIL-34 (enchainements § 2): pass a card from one workflow to another (same card), return to an earlier state,
// linked follow-up (originTaskId), batch moves. History and results kept, acceptance never carried, dependents correct,
// exact preview required before confirmation.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openTaskStore, previewWorkflowMove } from '../lib/task-store/index.mjs';

const REPO = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const userData = process.platform === 'darwin' ? join(homedir(), 'Library', 'Application Support')
  : join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'));
const runRoot = join(userData, `aikido-workflow-move-${process.pid}-${randomUUID()}`);
mkdirSync(runRoot, { recursive: true, mode: 0o700 });
after(() => rmSync(runRoot, { recursive: true, force: true }));

let counter = 0;
const open = (name) => openTaskStore({
  workspacePath: REPO, storeRoot: join(runRoot, name), actor: { id: 'alice', type: 'human', scope: { projectId: 'p' } },
  clock: () => new Date('2026-12-05T12:00:00.000Z'), idGenerator: () => `t-${++counter}`,
});
const custom = { schemaVersion: 'workflow/2', id: 'redaction', version: '1.0.0', label: 'Rédaction', entry: 'plan',
  states: [
    { id: 'plan', label: 'Préparation', type: 'task', stage: 'plan', next: 'ecrire' },
    { id: 'ecrire', label: 'Écriture', type: 'task', stage: 'dispatch', agent: 'redacteur', tools: ['web'], next: 'relire' },
    { id: 'relire', label: 'Relecture', type: 'task', stage: 'verify', next: 'valider' },
    { id: 'valider', label: 'Validation', type: 'approval', next: 'ok' },
    { id: 'ok', label: 'Terminé', type: 'terminal', outcome: 'success' },
  ] };
function reviewed(store, task) {
  const attempt = store.startAttempt(task.id, null, { expectedRevision: task.revision });
  const running = store.markAttemptStarted(task.id, attempt.attempt.id, { expectedRevision: attempt.task.revision });
  return store.recordAttemptResult(task.id, running.attempt.id, { status: 'ok', summary: 'premier jet' }).task;
}

test('the preview is exact: equivalents proposed, reuse, redo, capabilities, criteria and dependents listed', () => {
  const store = open('preview');
  store.registerWorkflow(custom);
  const card = store.createTask({ title: 'Article', state: 'ready' });
  const downstream = store.createTask({ title: 'Publier', state: 'ready', predecessors: { join: 'all', items: [{ taskId: card.id }] } });
  const preview = store.previewWorkflowMove(card.id, { workflowId: 'redaction', workflowVersion: '1.0.0' });
  assert.equal(preview.kind, 'move');
  assert.equal(preview.to.stepId, 'plan', 'entry state by default');
  assert.ok(preview.equivalents.some(pair => pair.from === 'plan' && pair.to === 'plan'), 'same stage proposed');
  assert.equal(preview.equivalents.every(pair => pair.applied === false), true, 'never applied on their own');
  assert.deepEqual(preview.capabilities.gained.sort(), ['agent:redacteur', 'tool:web']);
  assert.deepEqual(preview.criteria.added, ['relire', 'valider']);
  assert.deepEqual(preview.dependents, [downstream.id]);
  assert.match(preview.digest, /^[a-f0-9]{64}$/);
  assert.deepEqual(previewWorkflowMove({ card, from: store.getWorkflow('automatic').definition, to: custom, dependents: [downstream.id] }).digest,
    preview.digest, 'pure function and store agree');
  assert.throws(() => store.moveWorkflow(card.id, { workflowId: 'redaction', workflowVersion: '1.0.0', previewDigest: 'f'.repeat(64) },
    { expectedRevision: card.revision }), /preview/i);
  assert.throws(() => store.moveWorkflow(card.id, { workflowId: 'redaction', workflowVersion: '1.0.0' }, { expectedRevision: card.revision }), /preview/i);
});

test('passage keeps history and results, never carries acceptance, dependents wait for the new end', () => {
  const store = open('move');
  store.registerWorkflow(custom);
  const card = store.createTask({ title: 'Article', state: 'ready' });
  const downstream = store.createTask({ title: 'Publier', state: 'ready', predecessors: { join: 'all', items: [{ taskId: card.id }] } });
  const done = reviewed(store, card);
  const accepted = store.acceptTask(done.id, { accepted: true }, { expectedRevision: done.revision });
  assert.equal(store.predecessorStatus(store.getTask(downstream.id)).items[0].state, 'met');
  const preview = store.previewWorkflowMove(card.id, { workflowId: 'redaction', workflowVersion: '1.0.0', entry: 'ecrire' });
  const moved = store.moveWorkflow(card.id, { workflowId: 'redaction', workflowVersion: '1.0.0', entry: 'ecrire',
    previewDigest: preview.digest, reason: 'mauvais workflow' }, { expectedRevision: accepted.revision });
  assert.equal(moved.id, card.id, 'same card');
  assert.equal(moved.workflowId, 'redaction');
  assert.equal(moved.stepId, 'ecrire');
  assert.equal(moved.state, 'ready');
  assert.equal(moved.acceptance.accepted, false, 'acceptance only valid for the workflow that produced it');
  assert.equal(moved.result.summary, 'premier jet', 'result kept');
  assert.deepEqual(moved.attempts, accepted.attempts, 'attempts kept');
  const [entry] = moved.workflowHistory;
  assert.equal(entry.kind, 'move');
  assert.equal(entry.from.workflowId, 'automatic');
  assert.equal(entry.acceptance.accepted, true, 'former acceptance recorded in history');
  assert.equal(entry.result.summary, 'premier jet');
  assert.equal(entry.reason, 'mauvais workflow');
  const after = store.predecessorStatus(store.getTask(downstream.id));
  assert.equal(after.items[0].state, 'waiting', 'dependent keeps its link and waits for the new end');
  assert.deepEqual(store.getTask(downstream.id).predecessors.items.map(item => item.taskId), [card.id]);
});

test('return goes back to an earlier state of the same workflow; a running card cannot move', () => {
  const store = open('return');
  store.registerWorkflow(custom);
  const card = store.createTask({ title: 'Article', state: 'ready', workflowId: 'redaction', workflowVersion: '1.0.0' });
  const step = store.advanceWorkflow(card.id, { toStepId: 'ecrire' }, { expectedRevision: card.revision });
  const later = store.advanceWorkflow(step.id, { toStepId: 'relire' }, { expectedRevision: step.revision });
  const preview = store.previewWorkflowMove(card.id, { kind: 'return', entry: 'ecrire' });
  assert.equal(preview.kind, 'return');
  assert.deepEqual(preview.redo, ['ecrire', 'relire']);
  const back = store.moveWorkflow(card.id, { kind: 'return', entry: 'ecrire', previewDigest: preview.digest }, { expectedRevision: later.revision });
  assert.equal(back.workflowId, 'redaction');
  assert.equal(back.stepId, 'ecrire');
  assert.equal(back.workflowHistory.at(-1).kind, 'return');
  assert.throws(() => store.previewWorkflowMove(card.id, { kind: 'return', entry: 'relire' }), /earlier/i);
  assert.throws(() => store.previewWorkflowMove(card.id, { kind: 'return', entry: 'ok' }), /terminal/i);
  const attempt = store.startAttempt(back.id, null, { expectedRevision: back.revision });
  const running = store.markAttemptStarted(back.id, attempt.attempt.id, { expectedRevision: attempt.task.revision });
  const p2 = store.previewWorkflowMove(card.id, { workflowId: 'automatic' });
  assert.throws(() => store.moveWorkflow(card.id, { workflowId: 'automatic', previewDigest: p2.digest },
    { expectedRevision: running.task.revision }), /running|interrupt/i);
});

test('linked follow-up records its origin; batch moves only cards in the same state', () => {
  const store = open('batch');
  store.registerWorkflow(custom);
  const origin = store.createTask({ title: 'Spécification', state: 'ready' });
  const follow = store.createTask({ title: 'Réalisation', state: 'backlog', originTaskId: origin.id });
  assert.equal(follow.originTaskId, origin.id);
  assert.throws(() => store.createTask({ title: 'X', originTaskId: 'absent' }), /not found/i);
  const a = store.createTask({ title: 'A', state: 'ready' });
  const b = store.createTask({ title: 'B', state: 'ready' });
  const items = [a, b].map(card => ({ taskId: card.id, expectedRevision: card.revision,
    previewDigest: store.previewWorkflowMove(card.id, { workflowId: 'redaction', workflowVersion: '1.0.0' }).digest }));
  const moved = store.moveWorkflows(items, { workflowId: 'redaction', workflowVersion: '1.0.0' });
  assert.deepEqual(moved.map(card => card.workflowId), ['redaction', 'redaction']);
  const c = store.createTask({ title: 'C', state: 'ready' });
  const d = store.createTask({ title: 'D', state: 'backlog' });
  const mixed = [c, d].map(card => ({ taskId: card.id, expectedRevision: card.revision,
    previewDigest: store.previewWorkflowMove(card.id, { workflowId: 'redaction', workflowVersion: '1.0.0' }).digest }));
  assert.throws(() => store.moveWorkflows(mixed, { workflowId: 'redaction', workflowVersion: '1.0.0' }), /same state/i);
  assert.equal(store.getTask(c.id).workflowId, 'automatic', 'nothing moved when the batch is refused');
});
