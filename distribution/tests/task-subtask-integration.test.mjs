// Sous-tâches : intégration de leurs résultats à la fin de la tâche principale (défaut) ou en continu.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openTaskStore } from '../lib/task-store/index.mjs';

const REPO = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const runRoot = join(realpathSync(tmpdir()), `aikido-subtask-integration-${process.pid}-${randomUUID()}`);
mkdirSync(runRoot, { recursive: true, mode: 0o700 });
after(() => rmSync(runRoot, { recursive: true, force: true }));
let counter = 0;
const store = () => openTaskStore({ workspacePath: REPO, storeRoot: join(runRoot, 's'),
  actor: { id: 'alice', type: 'human', scope: { projectId: 'p' } }, idGenerator: () => `t-${++counter}` });

test('subtaskIntegration : absent (fin par défaut), continuous, modifié puis retiré ; valeur inconnue refusée', () => {
  const s = store();
  try {
    assert.equal(s.createTask({ title: 'défaut' }).subtaskIntegration, undefined, 'absent : à la fin');
    const t = s.createTask({ title: 'suivie', subtaskIntegration: 'continuous' });
    assert.equal(t.subtaskIntegration, 'continuous');
    const end = s.updateTask(t.id, { subtaskIntegration: 'end' }, { expectedRevision: t.revision });
    assert.equal(end.subtaskIntegration, 'end');
    const cleared = s.updateTask(t.id, { subtaskIntegration: null }, { expectedRevision: end.revision });
    assert.equal(cleared.subtaskIntegration, undefined);
    assert.throws(() => s.createTask({ title: 'x', subtaskIntegration: 'sometimes' }), /subtaskIntegration must be end\|continuous/);
  } finally { s.close?.(); }
});
