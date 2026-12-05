// PIL-08 : étude des dépendances (donnees-api § 3) — analyse déterministe (conflit d'écriture par `touches`, lien
// redondant, cycle) puis proposition d'agent validée, jamais appliquée sans décision tracée.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openTaskStore, studyDependencies } from '../lib/task-store/index.mjs';

const REPO = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const runRoot = join(realpathSync(tmpdir()), `aikido-task-study-${process.pid}-${randomUUID()}`);
mkdirSync(runRoot, { recursive: true, mode: 0o700 });
after(() => rmSync(runRoot, { recursive: true, force: true }));
let counter = 0;
const store = (name) => openTaskStore({ workspacePath: REPO, storeRoot: join(runRoot, name),
  actor: { id: 'alice', type: 'human', scope: { projectId: 'p' } }, idGenerator: () => `t-${++counter}` });
const card = (id, predecessors = [], touches) => ({ id, predecessors: { join: 'all', items: predecessors.map((taskId) => ({ taskId })) },
  ...(touches ? { touches } : {}) });

test('PIL-08 c1 : conflit d\'écriture détecté par touches, sauf si un chemin ordonne déjà les tâches', () => {
  const study = studyDependencies([
    card('a', [], ['src/engine']),
    card('b', [], ['src/engine/work-plan.ts']),
    card('c', [], ['docs']),
    card('d', ['a'], ['src/engine/x.ts']),
    card('e', []),
  ]);
  assert.deepEqual(study.conflicts, [{ tasks: ['a', 'b'], paths: ['src/engine', 'src/engine/work-plan.ts'] }],
    'a-d est ordonné (d suit a), b-d ne se chevauchent pas');
  assert.deepEqual(study.unknownTouches, ['e'], 'une carte sans touches est signalée, jamais supposée sans conflit');
  const same = studyDependencies([card('b', [], ['src/engine/work-plan.ts']), card('a', [], ['src/engine'])]);
  assert.deepEqual(same.conflicts, [{ tasks: ['a', 'b'], paths: ['src/engine', 'src/engine/work-plan.ts'] }], 'ordre des cartes sans effet');
});

test('PIL-08 c3 : lien redondant (transitif) et cycle signalés avec leur chemin', () => {
  const study = studyDependencies([card('a'), card('b', ['a']), card('c', ['b', 'a'])]);
  assert.deepEqual(study.redundant, [{ taskId: 'c', predecessorId: 'a', via: ['a', 'b', 'c'] }]);
  assert.deepEqual(study.cycles, []);
  const cyclic = studyDependencies([card('a', ['c']), card('b', ['a']), card('c', ['b'])]);
  assert.deepEqual(cyclic.cycles, [{ path: ['a', 'c', 'b', 'a'] }], 'cycle rapporté sans lever d\'erreur');
});

test('PIL-08 c2 : proposition validée par schéma, jamais appliquée sans décision ; accepter et refuser tracés', () => {
  const s = store('p');
  try {
    const a = s.createTask({ title: 'amont', touches: ['src/a.ts'] });
    const b = s.createTask({ title: 'aval', touches: ['src/a.ts'] });
    const c = s.createTask({ title: 'autre' });
    for (const bad of [{ from: a.id, to: b.id, type: 'order' }, { from: a.id, to: b.id, type: 'x', reason: 'r', evidence: ['e'] },
      { from: a.id, to: a.id, type: 'order', reason: 'r', evidence: ['e'] }, { from: a.id, to: b.id, type: 'order', reason: 'r', evidence: [], extra: 1 },
      { from: 'nope', to: b.id, type: 'order', reason: 'r', evidence: ['e'] }])
      assert.throws(() => s.proposeDependency(bad));
    const p1 = s.proposeDependency({ from: a.id, to: b.id, type: 'order', reason: 'même fichier', evidence: ['touches: src/a.ts'] });
    assert.equal(p1.proposal.state, 'pending');
    assert.deepEqual(s.getTask(b.id).predecessors?.items ?? [], [], 'aucune proposition appliquée sans décision');
    const accepted = s.decideDependency(b.id, p1.proposal.id, { accept: true });
    assert.deepEqual(accepted.predecessors.items, [{ taskId: a.id, kind: 'order', origin: 'proposed', reason: 'même fichier' }]);
    const kept = accepted.dependencyProposals.find((x) => x.id === p1.proposal.id);
    assert.equal(kept.state, 'accepted');
    assert.equal(kept.decidedBy, 'alice');
    assert.ok(kept.decidedAt);
    assert.throws(() => s.decideDependency(b.id, p1.proposal.id, { accept: false }), /already decided/);
    const p2 = s.proposeDependency({ from: b.id, to: a.id, type: 'order', reason: 'inverse', evidence: ['agent'] });
    assert.throws(() => s.decideDependency(a.id, p2.proposal.id, { accept: true }), (error) => error.code === 'cycle');
    assert.equal(s.getTask(a.id).dependencyProposals[0].state, 'pending', 'un refus de cycle laisse la proposition à décider');
    const rejected = s.decideDependency(a.id, p2.proposal.id, { accept: false, reason: 'cycle' });
    assert.equal(rejected.dependencyProposals[0].state, 'rejected');
    assert.deepEqual(rejected.predecessors?.items ?? [], []);
    const study = s.studyDependencies();
    assert.deepEqual(study.conflicts, [], 'a et b sont maintenant ordonnés');
    assert.deepEqual(study.unknownTouches, [c.id]);
  } finally { s.close(); }
});
