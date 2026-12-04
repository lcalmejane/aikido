// PIL-07 : estimation de durée portée par la carte (donnees-api § 2) — absente = inconnue, jamais devinée.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openTaskStore } from '../lib/task-store/index.mjs';

const REPO = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const runRoot = join(realpathSync(tmpdir()), `aikido-task-estimate-${process.pid}-${randomUUID()}`);
mkdirSync(runRoot, { recursive: true, mode: 0o700 });
after(() => rmSync(runRoot, { recursive: true, force: true }));
let counter = 0;
const store = () => openTaskStore({ workspacePath: REPO, storeRoot: join(runRoot, 's'),
  actor: { id: 'alice', type: 'human', scope: { projectId: 'p' } }, idGenerator: () => `t-${++counter}` });

test('PIL-07 : estimate créé, modifié, retiré ; entrée invalide refusée', () => {
  const s = store();
  try {
    const none = s.createTask({ title: 'sans' });
    assert.equal(none.estimate, undefined, 'durée inconnue jamais inventée');
    const t = s.createTask({ title: 'a', estimate: { value: 2, unit: 'session' } });
    assert.deepEqual(t.estimate, { value: 2, unit: 'session', source: 'manual' });
    const u = s.updateTask(t.id, { estimate: { value: 30, unit: 'minute', source: 'measured' } }, { expectedRevision: t.revision });
    assert.deepEqual(u.estimate, { value: 30, unit: 'minute', source: 'measured' });
    const v = s.updateTask(t.id, { estimate: null }, { expectedRevision: u.revision });
    assert.equal(v.estimate, undefined);
    for (const bad of [{ value: 0, unit: 'session' }, { value: 1, unit: 'day' }, { value: 1, unit: 'minute', source: 'x' },
      { value: 1, unit: 'minute', extra: 1 }, 5])
      assert.throws(() => s.createTask({ title: 'x', estimate: bad }));
  } finally { s.close(); }
});
