// Touch estimate for orchestrated sub-tasks (Pilotage PIL-44). Orchestrator level only, a recommendation: never injected
// into agent prompts. Sub-tasks with distinct estimated files run in parallel; overlapping ones run one after the other,
// or their shared zone goes to a single agent. Unknown estimates are kept apart (conservative), never guessed.
const norm = value => String(value).replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
const toRegex = glob => new RegExp(`^${norm(glob).split('**').map(part => part.split('*').map(text =>
  text.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*')}$`);

/** True when two estimated touches can reach the same file (equal path, directory prefix or glob). */
export function touchesOverlap(left, right) {
  const a = norm(left), b = norm(right);
  if (a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`)) return true;
  if (a.includes('*') && toRegex(a).test(b)) return true;
  if (b.includes('*') && toRegex(b).test(a)) return true;
  const stem = text => text.split('*')[0].replace(/\/[^/]*$/, '');
  return a.includes('*') && b.includes('*') && (stem(a).startsWith(stem(b)) || stem(b).startsWith(stem(a)));
}

/**
 * subtasks: [{ id, touches: string[] }] (estimates, e.g. from hybrid search) → { batches, shared, unknown, conflicts }.
 * `batches` run one after the other, sub-tasks inside a batch in parallel; `shared` lists each overlapping zone with the
 * single agent recommended to own it. Input order is kept (first listed = owner and earlier batch).
 */
export function planSubtaskBatches(subtasks) {
  const known = [], unknown = [];
  for (const task of subtasks ?? []) {
    if (!task || typeof task.id !== 'string') continue;
    const touches = Array.isArray(task.touches) ? task.touches.filter(item => typeof item === 'string' && item.trim()) : [];
    (touches.length ? known : unknown).push({ id: task.id, touches });
  }
  const conflicts = [];
  for (let i = 0; i < known.length; i += 1) for (let j = i + 1; j < known.length; j += 1) {
    const paths = known[i].touches.flatMap(a => known[j].touches.filter(b => touchesOverlap(a, b)).map(b => (a.length <= b.length ? a : b)));
    if (paths.length) conflicts.push({ between: [known[i].id, known[j].id], paths: [...new Set(paths)] });
  }
  const clash = (x, y) => conflicts.some(c => c.between.includes(x) && c.between.includes(y));
  const batches = [];
  for (const task of known) {
    const batch = batches.find(group => group.every(id => !clash(id, task.id)));
    if (batch) batch.push(task.id); else batches.push([task.id]);
  }
  const zones = new Map();
  for (const conflict of conflicts) for (const path of conflict.paths) {
    const zone = zones.get(path) ?? new Set();
    conflict.between.forEach(id => zone.add(id));
    zones.set(path, zone);
  }
  const order = new Map(known.map((task, index) => [task.id, index]));
  const shared = [...zones].map(([path, ids]) => {
    const list = [...ids].sort((a, b) => order.get(a) - order.get(b));
    return { path, subtasks: list, owner: list[0] };
  });
  if (unknown.length) batches.push(...unknown.map(task => [task.id]));
  return { batches, shared, unknown: unknown.map(task => task.id), conflicts, parallel: batches.some(batch => batch.length > 1) };
}
