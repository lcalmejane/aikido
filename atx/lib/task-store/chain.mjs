// workflow-chain/1 (Pilotage PIL-33, enchainements § 1): ordered "when, if, then" rules linking workflows, kept outside
// the workflows (published versions stay immutable). Pure functions: validate, simulate, plan the outputs of one end.
// Agent outputs are data: they never choose a workflow, a target or a right outside those of the link.
export const CHAIN_SCHEMA = 'workflow-chain/1';
export const CHAIN_TARGETS = Object.freeze(['backlog', 'workflow', 'same-card', 'return', 'none']);
export const CHAIN_MODES = Object.freeze(['auto', 'confirm', 'manual']);
export const CHAIN_LIMITS = Object.freeze({ links: 200, depth: 8, cards: 50, maxVisits: 3 });

const OUTCOMES = ['success', 'failure', 'cancelled'];
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const SEMVER = /^\d+\.\d+\.\d+$/;
const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const isText = value => typeof value === 'string' && value.trim().length > 0;
const positive = (value, max) => Number.isInteger(value) && value >= 1 && value <= max;
// Fields an agent output may carry into a created card; everything else (workflow, target, rights…) is dropped.
const TASK_FIELDS = ['key', 'title', 'summary', 'prompt', 'dependsOn', 'acceptanceCriteria', 'touches', 'estimate', 'priority'];

export function valueAt(root, path) {
  return String(path).split('.').reduce((value, key) => value == null ? undefined : value[key], root);
}

function validateTest(test, where, error) {
  if (!isObject(test)) return error(`${where}: condition must be an object`);
  if (test.visitsBelow !== undefined) {
    if (!positive(test.visitsBelow, 100)) error(`${where}: visitsBelow must be an integer from 1 to 100`);
    return;
  }
  if (!isText(test.path)) return error(`${where}: condition needs a path or visitsBelow`);
  const tests = ['equals', 'notEquals', 'in', 'exists'].filter(name => test[name] !== undefined);
  if (tests.length !== 1) error(`${where}: condition needs exactly one of equals, notEquals, in, exists`);
  if (test.in !== undefined && !Array.isArray(test.in)) error(`${where}: in must be an array`);
  if (test.exists !== undefined && typeof test.exists !== 'boolean') error(`${where}: exists must be a boolean`);
}

/** Structure checks, then conflicts: two enabled rules moving the same card from the same end (the first wins). */
export function validateChain(chain) {
  const errors = [], warnings = [];
  const error = message => { errors.push(message); };
  if (!isObject(chain)) return { valid: false, errors: ['chain must be an object'], warnings };
  if (chain.schemaVersion !== CHAIN_SCHEMA) error(`schemaVersion must be ${CHAIN_SCHEMA}`);
  if (!ID.test(chain.id ?? '')) error('id is invalid');
  if (!SEMVER.test(chain.version ?? '')) error('version must be x.y.z');
  if (chain.select !== undefined && !['all', 'first', 'ask'].includes(chain.select)) error('select must be all, first or ask');
  if (chain.maxVisits !== undefined && !positive(chain.maxVisits, 20)) error('maxVisits must be an integer from 1 to 20');
  if (chain.maxCards !== undefined && !positive(chain.maxCards, 500)) error('maxCards must be an integer from 1 to 500');
  if (!Array.isArray(chain.links) || !chain.links.length) error('links must be a non-empty list');
  else if (chain.links.length > CHAIN_LIMITS.links) error(`links: at most ${CHAIN_LIMITS.links}`);
  const ids = new Set();
  for (const [index, link] of (Array.isArray(chain.links) ? chain.links : []).entries()) {
    const where = `links[${index}]`;
    if (!isObject(link)) { error(`${where}: must be an object`); continue; }
    if (!ID.test(link.id ?? '')) error(`${where}: id is invalid`);
    else if (ids.has(link.id)) error(`${where}: duplicate id ${link.id}`);
    ids.add(link.id);
    const from = link.from;
    if (!isObject(from) || !ID.test(from.workflow ?? '')) error(`${where}: from.workflow is required`);
    else {
      if (from.state !== undefined && !ID.test(from.state)) error(`${where}: from.state is invalid`);
      if (from.outcome !== undefined && !OUTCOMES.includes(from.outcome)) error(`${where}: from.outcome must be success, failure or cancelled`);
    }
    if (link.when !== undefined) {
      const keys = isObject(link.when) ? Object.keys(link.when) : [];
      if (keys.length !== 1 || !['all', 'any'].includes(keys[0]) || !Array.isArray(link.when[keys[0]])) error(`${where}: when must be { all: [...] } or { any: [...] }`);
      else link.when[keys[0]].forEach((test, i) => validateTest(test, `${where}.when.${keys[0]}[${i}]`, error));
    }
    const to = link.to;
    if (!isObject(to) || !CHAIN_TARGETS.includes(to.kind)) error(`${where}: to.kind must be one of ${CHAIN_TARGETS.join(', ')}`);
    else {
      if ((to.kind === 'workflow' || to.kind === 'backlog' || to.kind === 'same-card') && !ID.test(to.workflow ?? '')) error(`${where}: to.workflow is required`);
      if (to.kind === 'backlog' && !ID.test(to.backlogId ?? '')) error(`${where}: to.backlogId is required`);
      if (to.kind === 'return' && !ID.test(to.state ?? '')) error(`${where}: to.state is required`);
    }
    if (link.map !== undefined && !(isObject(link.map) && Object.values(link.map).every(isText))) error(`${where}: map values must be paths`);
    if (link.mode !== undefined && !CHAIN_MODES.includes(link.mode)) error(`${where}: mode must be auto, confirm or manual`);
    if (link.max !== undefined && !positive(link.max, 500)) error(`${where}: max must be an integer from 1 to 500`);
    if (link.disabled !== undefined && typeof link.disabled !== 'boolean') error(`${where}: disabled must be a boolean`);
  }
  if (!errors.length) {
    const seen = new Map();
    for (const link of chain.links) {
      if (link.disabled || !['same-card', 'return'].includes(link.to.kind)) continue;
      const key = `${link.from.workflow}|${link.from.state ?? '*'}|${link.from.outcome ?? '*'}`;
      if (seen.has(key)) warnings.push(`${link.id}: moves the same card as ${seen.get(key)} from the same end; the first wins`);
      else seen.set(key, link.id);
    }
  }
  return { valid: !errors.length, errors, warnings };
}

function holds(link, context, visits) {
  if (!link.when) return true;
  const [mode, tests] = Object.entries(link.when)[0];
  const check = test => {
    if (test.visitsBelow !== undefined) return (visits[link.id] ?? 0) < test.visitsBelow;
    const value = valueAt(context, test.path);
    if (test.exists !== undefined) return (value !== undefined && value !== null) === test.exists;
    if (test.in) return test.in.some(item => JSON.stringify(item) === JSON.stringify(value));
    if ('notEquals' in test) return JSON.stringify(value) !== JSON.stringify(test.notEquals);
    return JSON.stringify(value) === JSON.stringify(test.equals);
  };
  return mode === 'all' ? tests.every(check) : tests.some(check);
}

/** Enabled rules from this end whose conditions hold, in list order, after `select`. */
export function matchLinks(chain, { workflow, state, outcome, context = {}, visits = {} }) {
  const matching = chain.links.filter(link => !link.disabled && link.from.workflow === workflow
    && (link.from.state === undefined || link.from.state === state)
    && (link.from.outcome === undefined || link.from.outcome === outcome) && holds(link, context, visits));
  const select = chain.select ?? 'all';
  // Two rules cannot move the same card at once: the first moving rule wins.
  let moved = false;
  const kept = matching.filter(link => {
    if (!['same-card', 'return'].includes(link.to.kind)) return true;
    if (moved) return false;
    moved = true;
    return true;
  });
  return { select, links: select === 'first' ? kept.slice(0, 1) : kept, ask: select === 'ask' && kept.length > 1 };
}

function taskItems(value, max) {
  const list = Array.isArray(value) ? value : Array.isArray(value?.tasks) ? value.tasks : [];
  const dropped = new Set();
  const tasks = list.slice(0, max).filter(isObject).map(item => {
    const task = {};
    for (const [key, field] of Object.entries(item)) {
      if (TASK_FIELDS.includes(key)) task[key] = field; else dropped.add(key);
    }
    return task;
  }).filter(task => isText(task.title));
  return { tasks, dropped: [...dropped], truncated: list.length > max };
}

/**
 * Outputs of one ended card. `end` = { card: { id, attempt, depth, rootTaskId, rights, cardsInChain }, workflow, state,
 * outcome, accepted, context, visits, done: Set|Array of idempotency keys already applied }.
 * A success leaves only once accepted; a failure or a cancellation leaves at the observed end.
 * Returns { actions, stopped, ask } — nothing is written here; the host applies `actions` atomically.
 */
export function planChainOutputs(chain, end) {
  const { card, outcome } = end;
  const stopped = [];
  if (outcome === 'success' && !end.accepted) return { actions: [], stopped: [{ reason: 'not-accepted' }], ask: false };
  const visits = end.visits ?? {};
  const matched = matchLinks(chain, { ...end, visits });
  if (!matched.links.length) return { actions: [], stopped: [{ reason: 'no-rule' }], ask: false };
  const done = new Set(end.done ?? []);
  const depth = card.depth ?? 0;
  const maxVisits = chain.maxVisits ?? CHAIN_LIMITS.maxVisits;
  let budget = (chain.maxCards ?? CHAIN_LIMITS.cards) - (card.cardsInChain ?? 0);
  const actions = [];
  for (const link of matched.links) {
    const key = `${card.id}:${card.attempt ?? 0}:${outcome}:${link.id}`;
    if (done.has(key)) { stopped.push({ linkId: link.id, reason: 'already-applied' }); continue; }
    if (link.to.kind === 'none') { actions.push({ linkId: link.id, key, kind: 'none' }); continue; }
    if ((visits[link.id] ?? 0) >= maxVisits) { stopped.push({ linkId: link.id, reason: 'max-visits' }); continue; }
    const creates = link.to.kind === 'backlog' || link.to.kind === 'workflow';
    if (creates && depth + 1 > CHAIN_LIMITS.depth) { stopped.push({ linkId: link.id, reason: 'max-depth' }); continue; }
    const mapped = Object.fromEntries(Object.entries(link.map ?? {}).map(([name, path]) => [name, valueAt(end.context ?? {}, path)]));
    // Target, workflow, rights and root come from the link and the upstream card only.
    const base = { linkId: link.id, key, kind: link.to.kind, mode: link.mode ?? 'confirm', rootTaskId: card.rootTaskId ?? card.id,
      parentId: card.id, depth: creates ? depth + 1 : depth, rights: card.rights ?? null };
    if (link.to.kind === 'backlog') {
      const { tasks, dropped, truncated } = taskItems(mapped.tasks, Math.min(link.max ?? 50, Math.max(0, budget)));
      if (!tasks.length) { stopped.push({ linkId: link.id, reason: budget <= 0 ? 'max-cards' : 'no-tasks' }); continue; }
      budget -= tasks.length;
      actions.push({ ...base, mode: link.mode ?? 'confirm', backlogId: link.to.backlogId, workflow: link.to.workflow, tasks,
        ...(dropped.length ? { dropped } : {}), ...(truncated ? { truncated: true } : {}) });
    } else if (link.to.kind === 'workflow') {
      if (budget <= 0) { stopped.push({ linkId: link.id, reason: 'max-cards' }); continue; }
      budget -= 1;
      actions.push({ ...base, workflow: link.to.workflow,
        prompt: typeof mapped.prompt === 'string' ? mapped.prompt.slice(0, 20000) : undefined,
        refs: Array.isArray(mapped.refs) ? mapped.refs.filter(isText).slice(0, 50) : [] });
    } else if (link.to.kind === 'same-card') actions.push({ ...base, workflow: link.to.workflow });
    else actions.push({ ...base, state: link.to.state });
  }
  return { actions, stopped, ask: matched.ask };
}

/** Paths through the chain from a start workflow (every rule assumed true), loops cut at maxVisits, depth at 8. */
export function simulateChain(chain, { start, maxPaths = 50 } = {}) {
  const validation = validateChain(chain);
  if (!validation.valid) return { valid: false, errors: validation.errors, paths: [] };
  const maxVisits = chain.maxVisits ?? CHAIN_LIMITS.maxVisits;
  const paths = [];
  const used = new Set();
  let truncated = false;
  const walk = (workflow, trail, visits) => {
    if (paths.length >= maxPaths) { truncated = true; return; }
    const out = chain.links.filter(link => !link.disabled && link.from.workflow === workflow && link.to.workflow);
    if (!out.length) { paths.push({ trail, end: 'end' }); return; }
    for (const link of out) {
      if ((visits[link.id] ?? 0) >= maxVisits) { paths.push({ trail: [...trail, link.id], end: 'max-visits' }); continue; }
      if (trail.length >= CHAIN_LIMITS.depth) { paths.push({ trail, end: 'max-depth' }); continue; }
      used.add(link.id);
      walk(link.to.workflow, [...trail, link.id], { ...visits, [link.id]: (visits[link.id] ?? 0) + 1 });
    }
  };
  walk(start ?? chain.links[0].from.workflow, [], {});
  const unused = chain.links.filter(link => !link.disabled && !used.has(link.id) && link.to.workflow).map(link => link.id);
  return { valid: true, errors: [], warnings: validation.warnings, paths, truncated, unused };
}
