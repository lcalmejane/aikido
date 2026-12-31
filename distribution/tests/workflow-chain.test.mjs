// PIL-33 (workflow-chain/1, enchainements § 1) and PIL-44 (sub-task batches from touch estimates, orchestrator only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateChain, simulateChain, planChainOutputs, planTaskStarts, touchesOverlap } from '../lib/task-store/index.mjs';

const chain = (links, extra = {}) => ({ schemaVersion: 'workflow-chain/1', id: 'produit', version: '1.0.0', links, ...extra });
const spec = { workflow: 'specification', state: 'fin', outcome: 'success' };
const card = { id: 'T1', attempt: 1, depth: 0, rights: { write: ['src'] } };
const end = (extra = {}) => ({ card, workflow: 'specification', state: 'fin', outcome: 'success', accepted: true, ...extra });
const product = chain([
  { id: 'spec-backlog', from: spec, when: { all: [{ path: 'states.redaction.kind', equals: 'plan' }] },
    to: { kind: 'backlog', backlogId: 'produit', workflow: 'realisation' }, map: { tasks: 'states.redaction.plan' }, mode: 'confirm', max: 50 },
  { id: 'spec-realisation', from: spec, when: { all: [{ path: 'states.redaction.kind', equals: 'lot' }] },
    to: { kind: 'workflow', workflow: 'realisation' }, map: { prompt: 'states.redaction.summary', refs: 'states.redaction.artifacts' }, mode: 'auto' },
]);

test('several rules between the same workflows: order and select', () => {
  const both = chain([
    { id: 'a', from: spec, to: { kind: 'workflow', workflow: 'realisation' } },
    { id: 'b', from: spec, to: { kind: 'workflow', workflow: 'realisation' }, mode: 'auto' },
    { id: 'back', from: { workflow: 'realisation' }, to: { kind: 'workflow', workflow: 'specification' } },
  ]);
  assert.deepEqual(validateChain(both), { valid: true, errors: [], warnings: [] });
  assert.deepEqual(planChainOutputs(both, end()).actions.map(a => a.linkId), ['a', 'b']);
  assert.deepEqual(planChainOutputs({ ...both, select: 'first' }, end()).actions.map(a => a.linkId), ['a']);
  const ask = planChainOutputs({ ...both, select: 'ask' }, end());
  assert.equal(ask.ask, true);
  assert.deepEqual(planChainOutputs(both, end({ workflow: 'other' })).stopped, [{ reason: 'no-rule' }]);
  // Two rules moving the same card: conflict shown at validation, the first wins.
  const moves = chain([{ id: 'm1', from: spec, to: { kind: 'same-card', workflow: 'x' } }, { id: 'm2', from: spec, to: { kind: 'same-card', workflow: 'y' } }]);
  assert.equal(validateChain(moves).warnings.length, 1);
  assert.deepEqual(planChainOutputs(moves, end()).actions.map(a => a.linkId), ['m1']);
  assert.equal(validateChain(chain([{ id: 'x', from: spec, to: { kind: 'teleport' } }])).valid, false);
});

test('accepted specification creates a backlog with its dependencies, nothing launched', () => {
  const context = { states: { redaction: { kind: 'plan', plan: [
    { key: 'api', title: 'API' }, { key: 'ui', title: 'Écran', dependsOn: ['api'] }] } } };
  const { actions } = planChainOutputs(product, end({ context }));
  assert.equal(actions.length, 1);
  assert.equal(actions[0].kind, 'backlog');
  assert.equal(actions[0].mode, 'confirm');
  assert.deepEqual(actions[0].tasks[1].dependsOn, ['api']);
  assert.equal(planChainOutputs(product, end({ context, accepted: false })).actions.length, 0);
});

test('accepted specification starts a realisation in auto mode', () => {
  const context = { states: { redaction: { kind: 'lot', summary: 'Faire le lot 1', artifacts: ['spec.md@abc'] } } };
  const [action] = planChainOutputs(product, end({ context })).actions;
  assert.deepEqual([action.kind, action.mode, action.workflow, action.prompt, action.refs], ['workflow', 'auto', 'realisation', 'Faire le lot 1', ['spec.md@abc']]);
  assert.equal(action.rootTaskId, 'T1');
  assert.equal(action.depth, 1);
});

test('replay and restart: no duplicate', () => {
  const context = { states: { redaction: { kind: 'lot', summary: 's' } } };
  const first = planChainOutputs(product, end({ context }));
  const again = planChainOutputs(product, end({ context, done: first.actions.map(a => a.key) }));
  assert.equal(again.actions.length, 0);
  assert.deepEqual(again.stopped, [{ linkId: 'spec-realisation', reason: 'already-applied' }]);
  // A new attempt is a new key.
  assert.equal(planChainOutputs(product, end({ context, card: { ...card, attempt: 2 }, done: first.actions.map(a => a.key) })).actions.length, 1);
});

test('loops and depth are bounded; overruns stop visibly, nothing created', () => {
  const loop = chain([
    { id: 'fix', from: { workflow: 'validation', outcome: 'failure' }, to: { kind: 'workflow', workflow: 'correction' } },
    { id: 'recheck', from: { workflow: 'correction' }, to: { kind: 'workflow', workflow: 'validation' } },
  ], { maxVisits: 2 });
  const sim = simulateChain(loop, { start: 'validation' });
  assert.equal(sim.valid, true);
  assert.ok(sim.paths.every(path => ['max-visits', 'max-depth', 'end'].includes(path.end)));
  assert.ok(sim.paths.some(path => path.end === 'max-visits'));
  const failed = { card, workflow: 'validation', outcome: 'failure' };
  assert.deepEqual(planChainOutputs(loop, { ...failed, visits: { fix: 2 } }).stopped, [{ linkId: 'fix', reason: 'max-visits' }]);
  assert.deepEqual(planChainOutputs(loop, { ...failed, card: { ...card, depth: 8 } }).stopped, [{ linkId: 'fix', reason: 'max-depth' }]);
  assert.equal(planChainOutputs(loop, failed).actions.length, 1, 'a failure leaves at the observed end, without acceptance');
  const many = { states: { redaction: { kind: 'plan', plan: Array.from({ length: 80 }, (_, i) => ({ title: `t${i}` })) } } };
  const [backlog] = planChainOutputs(product, end({ context: many, card: { ...card, cardsInChain: 45 } })).actions;
  assert.equal(backlog.tasks.length, 5);
  assert.equal(planChainOutputs(product, end({ context: many, card: { ...card, cardsInChain: 50 } })).stopped[0].reason, 'max-cards');
  const visitsBelow = chain([{ id: 'v', from: spec, when: { all: [{ visitsBelow: 1 }] }, to: { kind: 'none' } }]);
  assert.equal(planChainOutputs(visitsBelow, end({ visits: { v: 1 } })).actions.length, 0);
});

test('an agent output widens neither right nor target', () => {
  const context = { states: { redaction: { kind: 'plan', plan: [
    { title: 'Évasion', workflow: 'admin', backlogId: 'secret', rights: { write: ['/'] }, desiredAssignment: { agent: 'root' } }] } } };
  const [action] = planChainOutputs(product, end({ context })).actions;
  assert.deepEqual([action.workflow, action.backlogId, action.rights], ['realisation', 'produit', { write: ['src'] }]);
  assert.deepEqual(Object.keys(action.tasks[0]), ['title']);
  assert.deepEqual(action.dropped.sort(), ['backlogId', 'desiredAssignment', 'rights', 'workflow']);
  const redirected = { states: { redaction: { kind: 'lot', summary: 's', workflow: 'admin' } } };
  assert.equal(planChainOutputs(product, end({ context: redirected })).actions[0].workflow, 'realisation');
});

test('PIL-44: distinct estimated files start together, shared zones get one owner, unknowns run alone', () => {
  assert.equal(touchesOverlap('src/a.ts', 'src/a.ts'), true);
  assert.equal(touchesOverlap('src/ui', 'src/ui/board.ts'), true);
  assert.equal(touchesOverlap('src/**/*.css', 'src/ui/x.css'), true);
  assert.equal(touchesOverlap('src/api.ts', 'src/ui.ts'), false);
  const starts = plan => plan.starts.map(({ id, after }) => [id, ...after]);
  const parts = [
    { id: 'api', touches: ['src/api.ts'] },
    { id: 'ui', touches: ['src/ui/board.ts', 'src/shared.ts'] },
    { id: 'theme', touches: ['src/ui'] },
    { id: 'doc', touches: ['README.md', 'src/shared.ts'] },
    { id: 'mystery' },
  ];
  const plan = planTaskStarts(parts);
  assert.deepEqual(starts(plan), [['api'], ['ui'], ['theme', 'ui'], ['doc', 'ui'], ['mystery', 'api', 'theme', 'doc']]);
  assert.deepEqual(plan.shared.find(zone => zone.path === 'src/shared.ts'), { path: 'src/shared.ts', subtasks: ['ui', 'doc'], owner: 'ui' });
  assert.deepEqual(plan.unknown, ['mystery']);
  assert.equal(plan.parallel, true);
  assert.equal(planTaskStarts([{ id: 'a', touches: ['x'] }, { id: 'b', touches: ['x'] }]).parallel, false);
  // As many as possible start first: the one in the middle waits for both its neighbours.
  assert.deepEqual(starts(planTaskStarts([{ id: 'a', touches: ['x'] }, { id: 'b', touches: ['x', 'y'] }, { id: 'c', touches: ['y'] }])), [['a'], ['c'], ['b', 'a', 'c']]);
  // Writes checked against what was read: files and unknown estimates hold nothing back, prerequisites still do.
  const checked = planTaskStarts([...parts, { id: 'last', touches: ['z'], dependsOn: ['ui'] }], { checkedWrites: true });
  assert.deepEqual(starts(checked), [['api'], ['ui'], ['theme'], ['doc'], ['mystery'], ['last', 'ui']]);
  assert.deepEqual(checked.shared.map(zone => zone.path), ['src/ui', 'src/shared.ts']);
  assert.throws(() => planTaskStarts([{ id: 'a', dependsOn: ['b'] }, { id: 'b', dependsOn: ['a'] }]), { code: 'validation' });
});
