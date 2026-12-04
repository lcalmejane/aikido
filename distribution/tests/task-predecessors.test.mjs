// PIL-40 : précédentes conditionnelles (donnees-api § 2 et § 4) — join, until, delay, kind ; link, unlink ; cycle avec
// son chemin ; condition impossible expliquée et décidable.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openTaskStore } from '../lib/task-store/index.mjs';

const REPO = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const userData = process.platform === 'darwin' ? join(homedir(), 'Library', 'Application Support')
  : join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'));
const runRoot = join(userData, `aikido-task-predecessors-${process.pid}-${randomUUID()}`);
mkdirSync(runRoot, { recursive: true, mode: 0o700 });
after(() => rmSync(runRoot, { recursive: true, force: true }));

let clockMs = Date.parse('2026-12-04T10:00:00.000Z');
let counter = 0;
const open = (name, options = {}) => openTaskStore({
  workspacePath: REPO, storeRoot: join(runRoot, name), actor: { id: 'alice', type: 'human', scope: { projectId: 'p' } },
  clock: () => new Date(clockMs), idGenerator: () => `t-${++counter}`, ...options,
});

const ready = (store, title, extra = {}) => store.createTask({ title, state: 'ready', ...extra });
function review(store, task, status = 'ok') {
  const attempt = store.startAttempt(task.id, null, { expectedRevision: task.revision });
  const running = store.markAttemptStarted(task.id, attempt.attempt.id, { expectedRevision: attempt.task.revision });
  return store.recordAttemptResult(task.id, running.attempt.id, { status }).task;
}
const accept = (store, task) => {
  const reviewed = review(store, task);
  return store.acceptTask(reviewed.id, { accepted: true }, { expectedRevision: reviewed.revision });
};
function finish(store, task) {
  let current = accept(store, task);
  for (const toStepId of ['execute', 'verify', 'complete']) {
    if (current.stepId !== toStepId) current = store.advanceWorkflow(current.id, { toStepId }, { expectedRevision: current.revision });
  }
  return store.transitionTask(current.id, { to: 'done' }, { expectedRevision: current.revision });
}
const cancel = (store, task) => store.cancelTask(task.id, { expectedRevision: store.getTask(task.id).revision });
const downstream = (store, items, join = 'all') => ready(store, `aval-${++counter}`, { predecessors: { join, items } });
const state = (store, task) => store.predecessorStatus(store.getTask(task.id));

test('PIL-40 c1 : all, any, accepted, integrated, finished, failed, cancelled et délai', () => {
  const store = open('conditions');
  try {
    // accepted + délai : le délai part de l'acceptation, la tâche reste retenue jusque-là.
    const a = ready(store, 'amont accepté');
    const delayed = downstream(store, [{ taskId: a.id, until: 'accepted', delay: 60 }]);
    assert.deepEqual(state(store, delayed).blockers, [a.id]);
    accept(store, a);
    clockMs += 30_000;
    let status = state(store, delayed);
    assert.equal(status.satisfied, false);
    assert.equal(status.items[0].state, 'delayed');
    assert.equal(status.wakeAt, new Date(Date.parse(store.getTask(a.id).acceptance.acceptedAt) + 60_000).toISOString());
    assert.throws(() => store.startAttempt(delayed.id, null, { expectedRevision: delayed.revision }), { code: 'dependency_blocked' });
    clockMs += 31_000;
    assert.equal(state(store, delayed).satisfied, true);
    assert.deepEqual(store.blockingDependencies(store.getTask(delayed.id)), []);

    // integrated : satisfait par l'intégration enregistrée, pas par l'acceptation seule.
    const i = ready(store, 'amont intégré');
    const afterIntegration = downstream(store, [{ taskId: i.id, until: 'integrated' }]);
    const accepted = accept(store, i);
    assert.equal(state(store, afterIntegration).satisfied, false);
    store.recordIntegration(i.id, { state: 'integrated' }, { expectedRevision: accepted.revision });
    assert.equal(state(store, afterIntegration).satisfied, true);

    // failed et finished : un échec satisfait les deux ; une réussite satisfait finished seulement.
    const f = ready(store, 'amont en échec');
    const onFailure = downstream(store, [{ taskId: f.id, until: 'failed' }]);
    const onFinishFailed = downstream(store, [{ taskId: f.id, until: 'finished' }]);
    assert.equal(state(store, onFailure).satisfied, false);
    review(store, f, 'error');
    assert.equal(state(store, onFailure).satisfied, true);
    assert.equal(state(store, onFinishFailed).satisfied, true);
    const d = ready(store, 'amont terminé');
    const onFinishDone = downstream(store, [{ taskId: d.id, until: 'finished' }]);
    finish(store, d);
    assert.equal(state(store, onFinishDone).satisfied, true);

    // cancelled : satisfait par l'annulation de l'amont.
    const c = ready(store, 'amont annulé');
    const onCancel = downstream(store, [{ taskId: c.id, until: 'cancelled' }]);
    assert.equal(state(store, onCancel).satisfied, false);
    cancel(store, c);
    assert.equal(state(store, onCancel).satisfied, true);

    // all contre any ; un lien « information » ne retient jamais l'exécution.
    const x = ready(store, 'x');
    const y = ready(store, 'y');
    const info = ready(store, 'info');
    const all = downstream(store, [{ taskId: x.id, until: 'accepted' }, { taskId: y.id, until: 'accepted', kind: 'resource' },
      { taskId: info.id, kind: 'information' }]);
    const any = downstream(store, [{ taskId: x.id, until: 'accepted' }, { taskId: y.id, until: 'accepted' }], 'any');
    accept(store, x);
    assert.equal(state(store, any).satisfied, true, 'any : la première suffit');
    assert.equal(state(store, all).satisfied, false);
    assert.deepEqual(state(store, all).blockers, [y.id]);
    accept(store, y);
    assert.equal(state(store, all).satisfied, true, 'information ignorée, toutes acceptées');
    // dependsOn est remplacé par predecessors, sans double lecture.
    assert.throws(() => ready(store, 'ancien format', { dependsOn: [x.id] }), { code: 'validation' });
  } finally { store.close(); }
});

test('PIL-40 défaut : intégrée si la suivante lit les fichiers de l\'amont intégré, sinon acceptée', () => {
  const store = open('defaults');
  try {
    // Amont sans intégration (pas de worktree) : acceptée suffit.
    const plain = ready(store, 'amont non isolé', { touches: ['src/a'] });
    const afterPlain = downstream(store, [{ taskId: plain.id }]);
    accept(store, plain);
    assert.equal(state(store, afterPlain).items[0].until, 'accepted');
    assert.equal(state(store, afterPlain).satisfied, true);

    // Amont intégré : chemins qui se recouvrent, ou inconnus d'un côté = la suivante lit ses fichiers.
    const up = ready(store, 'amont isolé', { touches: ['src/a'] });
    const reads = ready(store, 'lit src/a/b.ts', { touches: ['src/a/b.ts'], predecessors: { join: 'all', items: [{ taskId: up.id }] } });
    const unknown = ready(store, 'chemins inconnus', { predecessors: { join: 'all', items: [{ taskId: up.id }] } });
    const elsewhere = ready(store, 'écrit ailleurs', { touches: ['docs'], predecessors: { join: 'all', items: [{ taskId: up.id }] } });
    const accepted = accept(store, up);
    store.recordIntegration(up.id, { state: 'branch', detail: 'task/x' }, { expectedRevision: accepted.revision });
    assert.equal(state(store, reads).items[0].until, 'integrated');
    assert.equal(state(store, reads).satisfied, false);
    assert.match(state(store, reads).items[0].detail, /branch/);
    assert.equal(state(store, unknown).items[0].until, 'integrated');
    assert.equal(state(store, elsewhere).items[0].until, 'accepted');
    assert.equal(state(store, elsewhere).satisfied, true);
    store.recordIntegration(up.id, { state: 'integrated' }, { expectedRevision: store.getTask(up.id).revision });
    assert.equal(state(store, reads).satisfied, true);
    assert.equal(state(store, unknown).satisfied, true);

    // Un plan task-plan/1 garde dependsOn (clés) et l'instancie en précédentes d'origine « plan ».
    const plan = store.createPlan({ title: 'plan', tasks: [{ key: 'p1', title: 'un' }, { key: 'p2', title: 'deux', dependsOn: ['p1'] }] });
    const { tasks } = store.instantiatePlan(plan.id, { authorized: true });
    assert.deepEqual(tasks[1].predecessors, { join: 'all', items: [{ taskId: tasks[0].id, origin: 'plan' }] });
    assert.equal(tasks[1].dependsOn, undefined);
  } finally { store.close(); }
});

test('PIL-40 c2 : cycle refusé avec son chemin, toutes conditions confondues ; link et unlink', () => {
  const store = open('cycles');
  try {
    const a = ready(store, 'a');
    const b = downstream(store, [{ taskId: a.id, until: 'finished' }]);
    const c = downstream(store, [{ taskId: b.id, kind: 'information' }]);
    assert.throws(() => store.linkPredecessor(a.id, { taskId: c.id, until: 'cancelled' }, { expectedRevision: a.revision }),
      (error) => error.code === 'cycle' && JSON.stringify(error.details?.path) === JSON.stringify([a.id, c.id, b.id, a.id])
        && error.message.includes(`${a.id} → ${c.id} → ${b.id} → ${a.id}`));
    assert.throws(() => store.linkPredecessor(a.id, { taskId: a.id }, { expectedRevision: a.revision }),
      (error) => error.code === 'cycle' && JSON.stringify(error.details?.path) === JSON.stringify([a.id, a.id]));
    // link ajoute ou remplace la condition d'une précédente ; unlink la retire ; dependsOn suit.
    const other = ready(store, 'autre');
    const linked = store.linkPredecessor(c.id, { taskId: other.id, until: 'accepted', delay: 5, reason: 'résultat attendu' },
      { expectedRevision: store.getTask(c.id).revision });
    assert.deepEqual(linked.predecessors.items.map((item) => item.taskId), [b.id, other.id]);
    assert.deepEqual(linked.predecessors.items[1], { taskId: other.id, until: 'accepted', delay: 5, reason: 'résultat attendu' });
    const changed = store.linkPredecessor(c.id, { taskId: other.id, until: 'finished' }, { expectedRevision: linked.revision });
    assert.equal(changed.predecessors.items.length, 2);
    assert.equal(changed.predecessors.items[1].until, 'finished');
    const unlinked = store.unlinkPredecessor(c.id, other.id, { expectedRevision: changed.revision });
    assert.deepEqual(unlinked.predecessors.items.map((item) => item.taskId), [b.id]);
    assert.throws(() => store.unlinkPredecessor(c.id, other.id, { expectedRevision: unlinked.revision }), { code: 'not_found' });
    assert.throws(() => downstream(store, [{ taskId: a.id, until: 'someday' }]), { code: 'validation' });
    assert.throws(() => downstream(store, [{ taskId: a.id, delay: -1 }]), { code: 'validation' });
  } finally { store.close(); }
});

test('PIL-40 c3 : condition impossible expliquée et décidable', () => {
  const store = open('impossible');
  try {
    const up = ready(store, 'amont');
    const down = downstream(store, [{ taskId: up.id, until: 'accepted' }]);
    cancel(store, up);
    const status = state(store, down);
    assert.equal(status.satisfied, false);
    assert.deepEqual(status.impossible.map((item) => [item.taskId, item.until, item.reason]), [[up.id, 'accepted', 'cancelled']]);
    assert.match(status.impossible[0].detail, /cancelled/);
    assert.deepEqual(status.impossible[0].choices, ['unlink', 'cancel']);
    // Intégration refusée : relancer l'amont fait partie des choix.
    const merge = ready(store, 'fusion');
    const afterMerge = downstream(store, [{ taskId: merge.id, until: 'integrated' }]);
    const merged = accept(store, merge);
    store.recordIntegration(merge.id, { state: 'conflict', detail: 'src/a.ts' }, { expectedRevision: merged.revision });
    assert.deepEqual(state(store, afterMerge).impossible[0].choices, ['unlink', 'retry', 'cancel']);
    // any : impossible seulement quand toutes le sont ; décider = retirer le lien libère l'aval.
    const other = ready(store, 'autre');
    const either = downstream(store, [{ taskId: up.id, until: 'accepted' }, { taskId: other.id, until: 'accepted' }], 'any');
    assert.deepEqual(state(store, either).impossible, []);
    const decided = store.unlinkPredecessor(down.id, up.id, { expectedRevision: store.getTask(down.id).revision });
    assert.equal(store.predecessorStatus(decided).satisfied, true);
    // Une précédente réussie rend « cancelled » et « failed » impossibles.
    const fine = ready(store, 'réussie');
    const onCancel = downstream(store, [{ taskId: fine.id, until: 'cancelled' }]);
    finish(store, fine);
    assert.equal(state(store, onCancel).impossible[0].reason, 'done');
  } finally { store.close(); }
});
