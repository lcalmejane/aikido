// PIL-36 (workflow-sync/1, synchronisation § 2 to § 4): three-way states, digest, preview, apply with expected
// fingerprint, ack as the only step that moves the common base, deletions never automatic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashWorkflow, syncItem, syncDigest, classifySync, syncPreview, selectSync, planSyncApply, applySyncWrite,
  draftFromPublished } from '../lib/task-store/index.mjs';

const wf = (id, version, label = id) => ({ schemaVersion: 'workflow/2', id, version, label, entry: 'a',
  states: [{ id: 'a', label: 'A', type: 'task', stage: 'dispatch', next: 'z' }, { id: 'z', label: 'Fin', type: 'terminal', outcome: 'success' }] });
const ref = definition => ({ version: definition.version, sha256: hashWorkflow(definition) });

test('every state is classified, first contact with different contents is a conflict', () => {
  const a = ref(wf('x', '1.0.0')), b = ref(wf('x', '1.0.1', 'autre')), c = ref(wf('x', '1.0.1', 'troisième'));
  assert.equal(classifySync(a, a, a), 'identical');
  assert.equal(classifySync(a, a, null), 'identical', 'equal fingerprints without base');
  assert.equal(classifySync(b, a, a), 'modified-here');
  assert.equal(classifySync(a, b, a), 'modified-there');
  assert.equal(classifySync(b, c, a), 'conflict');
  assert.equal(classifySync(a, b, null), 'conflict', 'first contact: never newest wins');
  assert.equal(classifySync(a, null, null), 'only-here');
  assert.equal(classifySync(null, a, null), 'only-there');
  assert.equal(classifySync(null, a, a), 'deleted-here');
  assert.equal(classifySync(a, null, a), 'deleted-there');
  assert.equal(classifySync(b, null, a), 'conflict', 'modified here, deleted there');
  assert.equal(classifySync(a, b, a, { reachable: false }), 'unknown');
});

test('digest is stable, item list sorted, preview counts differences per side', () => {
  const one = syncItem(wf('a', '1.0.0'), { updatedAt: '2026-12-05T00:00:00Z', updatedBy: 'u1' });
  const two = syncItem(wf('b', '1.0.0'));
  assert.deepEqual(syncDigest([two, one]).items.map(item => item.id), ['a', 'b']);
  assert.equal(syncDigest([two, one]).sha256, syncDigest([one, two]).sha256);
  assert.equal(syncDigest([one]).schemaVersion, 'workflow-sync/1');
  const here = [syncItem(wf('a', '1.0.1', 'local')), syncItem(wf('b', '1.0.0')), syncItem(wf('c', '1.0.0'))];
  const there = [syncItem(wf('a', '1.0.0')), syncItem(wf('d', '1.0.0'))];
  const bases = { a: ref(wf('a', '1.0.0')), b: ref(wf('b', '1.0.0')) };
  const preview = syncPreview({ here, there, bases, dependencies: { c: ['manquant'] } });
  const states = Object.fromEntries(preview.rows.map(row => [row.id, row.state]));
  assert.deepEqual(states, { a: 'modified-here', b: 'deleted-there', c: 'only-here', d: 'only-there' });
  assert.deepEqual(preview.differences, { here: 2, there: 2, conflicts: 0, missing: 1, unknown: 0 });
  assert.deepEqual(preview.rows.find(row => row.id === 'c').missing, ['manquant']);
  const offline = syncPreview({ here, there: null, bases });
  assert.equal(offline.differences.unknown, 3);
  assert.ok(offline.rows.every(row => row.state === 'unknown'));
});

test('deletion and conflicts are never selected automatically, explicit plan needs confirmation', () => {
  const here = [syncItem(wf('a', '1.0.0')), syncItem(wf('k', '1.0.1', 'ici')), syncItem(wf('m', '1.0.0'))];
  const there = [syncItem(wf('b', '1.0.0')), syncItem(wf('m', '1.0.1')), syncItem(wf('k', '1.0.1', 'là'))];
  const bases = { a: ref(wf('a', '1.0.0')), m: ref(wf('m', '1.0.0')) };
  const preview = syncPreview({ here, there, bases });
  assert.deepEqual(selectSync(preview, 'manual'), []);
  assert.deepEqual(selectSync(preview, 'pull').map(row => row.id).sort(), ['b', 'm']);
  assert.ok(!selectSync(preview, 'mirror').some(row => ['a', 'k'].includes(row.id)), 'deleted and conflict excluded');
  assert.throws(() => planSyncApply(preview, [{ id: 'a' }]), /confirm/i);
  assert.throws(() => planSyncApply(preview, [{ id: 'k' }]), /conflit/i);
  const plan = planSyncApply(preview, [{ id: 'a', confirmDelete: true }, { id: 'b' }]);
  assert.deepEqual(plan.map(step => [step.id, step.direction, step.op]), [['a', 'here', 'delete'], ['b', 'here', 'write']]);
  assert.deepEqual(planSyncApply(preview, [{ id: 'a', restore: true }]).map(step => [step.direction, step.op]), [['there', 'write']]);
});

test('apply never overwrites a changed destination and is idempotent', () => {
  const old = wf('x', '1.0.0'), mine = wf('x', '1.0.1', 'mine'), theirs = wf('x', '1.0.1', 'autre');
  assert.deepEqual(applySyncWrite(ref(old), { expected: hashWorkflow(old), definition: mine }), { ok: true, write: true });
  assert.equal(applySyncWrite(ref(theirs), { expected: hashWorkflow(old), definition: mine }).conflict, true);
  assert.deepEqual(applySyncWrite(ref(mine), { expected: hashWorkflow(old), definition: mine }), { ok: true, write: false },
    'replay after a write that was not acknowledged: nothing written twice');
  assert.equal(applySyncWrite(null, { expected: null, definition: mine }).write, true);
  assert.equal(applySyncWrite(ref(old), { expected: null, definition: mine }).conflict, true, 'appeared meanwhile');
  assert.equal(applySyncWrite(ref(old), { expected: hashWorkflow(old), delete: true }).conflict, true, 'delete needs confirmation');
  assert.deepEqual(applySyncWrite(ref(old), { expected: hashWorkflow(old), delete: true, confirmDelete: true }), { ok: true, delete: true });
  assert.deepEqual(applySyncWrite(null, { expected: hashWorkflow(old), delete: true, confirmDelete: true }), { ok: true, delete: false });
});

test('interrupted exchange resumes without duplicate or loss: base moves only on ack', () => {
  const peers = { here: new Map([['x', wf('x', '1.0.1', 'local')]]), there: new Map([['x', wf('x', '1.0.0')]]) };
  const bases = { x: ref(wf('x', '1.0.0')) };
  const items = side => [...peers[side].values()].map(definition => syncItem(definition));
  const step = () => syncPreview({ here: items('here'), there: items('there'), bases });
  // 1. preview interrupted: nothing changed, same result again
  assert.equal(step().rows[0].state, 'modified-here');
  // 2. apply written, ack lost
  const [write] = planSyncApply(step(), [{ id: 'x' }]);
  const target = peers.there.get('x');
  assert.equal(applySyncWrite(ref(target), { expected: write.expected, definition: peers.here.get('x') }).write, true);
  peers.there.set('x', peers.here.get('x'));
  assert.deepEqual(bases.x, ref(wf('x', '1.0.0')), 'base unchanged before ack');
  const resumed = step();
  assert.equal(resumed.rows[0].state, 'identical', 'equal fingerprints: nothing to send again');
  assert.equal(resumed.rows[0].ack, true, 'common base still to acknowledge');
  // 3. replayed apply writes nothing; ack sets the base
  assert.equal(applySyncWrite(ref(peers.there.get('x')), { expected: write.expected, definition: peers.here.get('x') }).write, false);
  bases.x = ref(peers.here.get('x'));
  assert.equal(step().rows[0].ack, false);
});

test('modifying on a Core Agent makes a marked draft and leaves the published version intact', () => {
  const published = wf('x', '1.0.3');
  const frozen = JSON.stringify(published);
  const draft = draftFromPublished(published, { ...published, label: 'édité' }, { author: 'u1', at: '2026-12-05T10:00:00Z' });
  assert.equal(draft.definition.version, '1.0.4');
  assert.deepEqual(draft.modified, { author: 'u1', at: '2026-12-05T10:00:00Z', origin: hashWorkflow(published), originVersion: '1.0.3' });
  assert.equal(JSON.stringify(published), frozen);
  assert.equal(draftFromPublished(null, wf('n', '9.9.9'), { author: 'u1', at: 'x' }).definition.version, '1.0.0');
});
