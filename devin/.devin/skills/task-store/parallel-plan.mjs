// Touch estimate for orchestrated sub-tasks (Pilotage PIL-44). Orchestrator level only, a recommendation: never injected
// into agent prompts. Tasks with distinct estimated files run side by side; overlapping ones wait for each other, or their
// shared zone goes to a single agent. Unknown estimates are kept apart (conservative), never guessed.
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
 * tasks: [{ id, touches, dependsOn }] (touches: estimates, e.g. from hybrid search) → { starts, shared, unknown, conflicts, parallel }.
 * `starts` gives, in launch order, each task and the ones it waits for (`after`): it starts as soon as those are finished,
 * whatever the others are doing. A task waits for its prerequisites, and for the tasks launched before it that reach the same
 * files; one without `touches` runs alone. `shared` lists each overlapping zone with the single agent recommended to own it.
 * `checkedWrites`: every agent writes with a tool that refuses a file changed since it was read (Kimono work session). Files
 * in common then hold nothing back, and `shared` only tells where a write may have to be done again.
 */
export function planTaskStarts(tasks, { checkedWrites = false } = {}) {
  const list = (tasks ?? []).filter(task => task && typeof task.id === 'string').map(task => ({ id: task.id,
    touches: Array.isArray(task.touches) ? task.touches.filter(item => typeof item === 'string' && item.trim()) : [],
    dependsOn: Array.isArray(task.dependsOn) ? task.dependsOn : [] }));
  const byId = new Map(list.map(task => [task.id, task]));
  const pathsOf = (x, y) => [...new Set(x.touches.flatMap(a => y.touches.filter(b => touchesOverlap(a, b)).map(b => (a.length <= b.length ? a : b))))];
  const overlaps = new Map();
  const common = (x, y) => {
    const key = JSON.stringify([x.id, y.id].sort());
    if (!overlaps.has(key)) overlaps.set(key, pathsOf(x, y));
    return overlaps.get(key);
  };
  const apart = (x, y) => !checkedWrites && (!x.touches.length || !y.touches.length || common(x, y).length > 0);

  // Launch order: what is ready goes first, each task beside the ones it does not clash with; tasks without touches come last.
  const order = [], placed = new Set();
  while (order.length < list.length) {
    const ready = list.filter(task => !placed.has(task.id) && task.dependsOn.every(id => placed.has(id) || !byId.has(id)))
      .sort((a, b) => Number(!a.touches.length) - Number(!b.touches.length));
    if (!ready.length) throw Object.assign(new Error('The dependencies of the plan form a cycle'), { code: 'validation' });
    const beside = [];
    for (const task of ready) if (!beside.some(other => apart(other, task))) beside.push(task);
    for (const task of beside) { order.push(task); placed.add(task.id); }
  }

  const before = new Map(), required = new Map(), starts = [], conflicts = [];
  order.forEach((task, index) => {
    const needs = task.dependsOn.filter(id => byId.has(id));
    required.set(task.id, new Set(needs.flatMap(id => [id, ...required.get(id)])));
    const earlier = order.slice(0, index);
    const waits = earlier.filter(other => needs.includes(other.id) || apart(other, task)).map(other => other.id);
    before.set(task.id, new Set(waits.flatMap(id => [id, ...before.get(id)])));
    starts.push({ id: task.id, after: waits.filter(id => !waits.some(other => before.get(other).has(id))) });
    for (const other of earlier) {
      const paths = required.get(task.id).has(other.id) ? [] : common(other, task);
      if (paths.length) conflicts.push({ between: [other.id, task.id], paths });
    }
  });
  const zones = new Map();
  for (const { between, paths } of conflicts) for (const path of paths) zones.set(path, new Set([...zones.get(path) ?? [], ...between]));
  const shared = [...zones].map(([path, ids]) => {
    const subtasks = order.filter(task => ids.has(task.id)).map(task => task.id);
    return { path, subtasks, owner: subtasks[0] };
  });
  return { starts, shared, unknown: list.filter(task => !task.touches.length).map(task => task.id), conflicts,
    parallel: order.some((task, index) => before.get(task.id).size < index) };
}
