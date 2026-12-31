import { validateRequest, validateResult as validateExchangeResult } from './exchange.mjs';
import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const policy = JSON.parse(readFileSync(new URL('./policy.json', import.meta.url), 'utf8'));
// Harnesses that ship their own general orchestrator: AI-KIDO always collaborates there.
const nativeHosts = new Set(['claude-code', 'kiro', 'codex', 'roo-code']);
const scopes = new Set([
  'general_orchestration', 'scoped_orchestration', 'delegation', 'specialist', 'utility'
]);
const taskStates = new Set(['pending', 'running', 'ok', 'partial', 'blocked', 'error']);

function number(value, label, minimum = 0) {
  if (!Number.isFinite(value) || value < minimum) {
    throw new Error(`${label} must be a finite number >= ${minimum}`);
  }
  return value;
}

function integer(value, label, minimum = 0) {
  number(value, label, minimum);
  if (!Number.isSafeInteger(value)) throw new Error(`${label} must be an integer`);
  return value;
}

function routeId(route) {
  if (!route || typeof route.model !== 'string' || !route.model.trim() ||
      typeof route.connection !== 'string' || !route.connection.trim()) {
    throw new Error('A route requires nonempty model and connection IDs');
  }
  return JSON.stringify([route.model, route.connection]);
}

function hostKey(snapshot) {
  const host = typeof snapshot?.host === 'string'
    ? snapshot.host.trim().toLowerCase().replace(/[ _]+/g, '-') : '';
  return host === 'copilot-cowork' ? 'cowork' : host;
}

export function hostProfile(snapshot, config = policy) {
  return config.host_profiles?.[hostKey(snapshot)] ?? null;
}

export function personaAgentType(persona, profile) {
  if (!profile || typeof persona !== 'string' || !persona.trim()) return null;
  const name = persona.toLowerCase();
  const rule = profile.persona_agent_types?.find(entry => entry.match.some(word => name.includes(word)));
  return rule?.agent_type ?? profile.default_agent_type ?? null;
}

function hostModelAllowed(snapshot, profile) {
  if (snapshot.can_select_model !== true) return false;
  if (profile?.can_select_model !== false) return true;
  if (snapshot.user_requested_model !== true || !snapshot.required_route) return false;
  routeId(snapshot.required_route);
  return true;
}

function withHostModelPolicy(snapshot, profile) {
  if (typeof snapshot.can_select_model !== 'boolean') {
    throw new TypeError('can_select_model must be a boolean');
  }
  return { ...snapshot, can_select_model: hostModelAllowed(snapshot, profile) };
}

/**
 * Coordination mode. The AI-KIDO orchestrator NEVER refuses to work:
 * - lead:        verified host, complete inventory, no other general orchestrator -> owns the request.
 * - collaborate: a native/general orchestrator exists (or ambiguous roles, or native harness)
 *                -> it stays in charge; AI-KIDO executes direct tools, guides it with the JSON
 *                plan, and takes over only what the native one verifiably cannot do.
 * - direct:      host or inventory cannot be established -> executes the work itself with its own
 *                tools, sequentially, without claiming coordination of other agents.
 */
export function activation(snapshot, config = policy) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    throw new Error('Capability snapshot must be an object');
  }
  const host = typeof snapshot.host === 'string'
    ? snapshot.host.trim().toLowerCase().replace(/[ _]+/g, '-') : '';
  const self = config.activation.self;
  const declared = snapshot.native_orchestrator;
  const parallel = typeof declared?.supports_parallel === 'boolean' ? declared.supports_parallel : null;
  const outcome = (coordination, reason, id = null) => ({
    status: 'active', coordination, reason,
    native_orchestrator: coordination === 'collaborate'
      ? { id: typeof declared?.id === 'string' && declared.id.trim() ? declared.id : id, supports_parallel: parallel }
      : null
  });
  if (nativeHosts.has(host) || config.activation.native_hosts.includes(host)) {
    return outcome('collaborate', 'native_host', `host:${host}`);
  }
  if (!config.activation.lead_hosts.includes(host)) return outcome('direct', 'unsupported_host');
  if (snapshot.inventory_complete !== true ||
      !Array.isArray(snapshot.agents) || !Array.isArray(snapshot.tools)) {
    return outcome('direct', 'incomplete_inventory');
  }
  const entries = [...snapshot.agents, ...snapshot.tools];
  const general = entries.find(entry => entry?.id !== self && entry?.scope === 'general_orchestration');
  if (general) return outcome('collaborate', 'native_orchestrator_present', general.id);
  const ambiguous = entries.findIndex(entry => !entry || typeof entry.id !== 'string' ||
    !entry.id.trim() || (entry.id !== self && !scopes.has(entry.scope)));
  if (ambiguous !== -1) return outcome('collaborate', 'ambiguous_inventory', entries[ambiguous]?.id || null);
  return { status: 'active', coordination: 'lead', reason: 'no_general_orchestrator', native_orchestrator: null };
}

/** Niveaux de complexité, du moins coûteux au plus coûteux (axiome : low < medium < high). */
export const LEVELS = ['low', 'medium', 'high'];
const rankOf = level => LEVELS.indexOf(level);

/**
 * Choix de la route par appariement de complexité (routing v3) : aucune grille de prix.
 * `task.complexity` : niveau requis (low, medium, high) ou `auto`, calculé par `optimize/complexity.mjs`.
 * `task.attempt` : rang de la tentative (0 la première) ; une reprise monte d'un niveau par tentative.
 * Chaque route disponible déclare `complexity` (low, medium, high ou auto) ; l'ordre des routes est la préférence.
 * Candidats : niveau ≥ niveau requis ; choix : le niveau le plus bas, puis l'ordre de préférence. Une route `auto`
 * (routeur qui choisit lui-même) sert quand la tâche est `auto` ou qu'aucune route à niveau ne convient.
 * Une route dont le taux de réussite mesuré à ce niveau est sous le seuil, après `min_samples` essais, est écartée.
 */
export function selectRoute(snapshot, task, config = policy) {
  const routing = config.routing;
  const rule = task?.class === undefined ? {} : routing.classes?.[task.class];
  if (!rule) throw new Error('Unknown task class');
  if (typeof snapshot.can_select_model !== 'boolean') throw new TypeError('can_select_model must be a boolean');
  const asked = task?.complexity ?? 'auto';
  if (asked !== 'auto' && rankOf(asked) < 0) throw new Error('Unknown complexity level');
  const attempt = integer(task?.attempt ?? 0, 'attempt');
  const required = asked === 'auto' ? 'auto'
    : LEVELS[Math.min(LEVELS.length - 1, rankOf(asked) + (routing.escalate_on_failure ? attempt : 0))];
  if (!snapshot.can_select_model) {
    return { status: 'selection_unsupported', model: null, connection: null, required,
      reason: 'Use permitted inherited model; do not claim a selected route' };
  }
  if (!Array.isArray(snapshot.available_routes)) throw new Error('available_routes must be an array');
  const minSamples = integer(routing.min_samples, 'min_samples', 1);
  const successRate = number(rule.min_success_rate ?? routing.min_success_rate, 'min_success_rate');
  if (successRate > 1) throw new Error('min_success_rate must be <= 1');
  const context = integer(task?.context_tokens ?? 0, 'context_tokens');
  const pinned = snapshot.required_route ? routeId(snapshot.required_route) : null;
  const seen = new Set();
  const routes = snapshot.available_routes.map((route, order) => {
    const id = routeId(route);
    if (seen.has(id)) throw new Error('Duplicate model/connection route');
    seen.add(id);
    if (route.mode !== undefined && route.mode !== null && (typeof route.mode !== 'string' || !route.mode.trim())) {
      throw new Error('A route mode must be a nonempty string');
    }
    const level = route.complexity ?? 'auto';
    if (level !== 'auto' && rankOf(level) < 0) throw new Error('Unknown route complexity');
    return { id, route, order, level };
  }).filter(({ id, route, level }) => {
    if (pinned && id !== pinned) return false;
    if (route.authorized === false) return false;
    if (route.context_tokens != null && integer(route.context_tokens, 'route context_tokens', 1) < context) return false;
    const stats = route.stats?.[required === 'auto' ? level : required];
    if (stats) {
      const samples = integer(stats.samples, 'samples');
      const passed = integer(stats.passed, 'passed');
      if (passed > samples) throw new Error('passed cannot exceed samples');
      if (samples >= minSamples && passed / samples < successRate) return false;
    }
    return true;
  });
  const tiered = routes.filter(item => item.level !== 'auto' && (required === 'auto' || rankOf(item.level) >= rankOf(required)))
    .sort((x, y) => rankOf(x.level) - rankOf(y.level) || x.order - y.order);
  const automatic = routes.filter(item => item.level === 'auto').sort((x, y) => x.order - y.order);
  const chosen = required === 'auto' ? automatic[0] ?? tiered[0] : tiered[0] ?? automatic[0];
  if (!chosen) return { status: 'blocked', reason: 'no_eligible_route', required };
  return { status: 'selected', model: chosen.route.model, connection: chosen.route.connection, complexity: chosen.level, required,
    ...(chosen.route.mode ? { mode: chosen.route.mode } : {}),
    reason: chosen.level === 'auto' ? 'router_decides' : required === 'auto' ? 'lowest_level' : 'lowest_matching_level' };
}


function inventory(entries, label) {
  if (!Array.isArray(entries)) throw new Error(`${label} must be an array`);
  const result = new Map();
  for (const entry of entries) {
    if (!entry || typeof entry.id !== 'string' || !entry.id.trim()) {
      throw new Error(`${label} entries require an ID`);
    }
    if (result.has(entry.id)) throw new Error(`Duplicate ${label} ID: ${entry.id}`);
    result.set(entry.id, entry);
  }
  return result;
}

function ids(values, label) {
  if (!Array.isArray(values) || values.some(value => typeof value !== 'string' || !value.trim()) ||
      new Set(values).size !== values.length) {
    throw new Error(`${label} must contain unique nonempty strings`);
  }
  return values;
}

function overlaps(a, b) {
  const left = withoutTrailingSlashes(a);
  const right = withoutTrailingSlashes(b);
  return a === '*' || b === '*' || left === right ||
    left.startsWith(`${right}/`) || right.startsWith(`${left}/`);
}

function withoutTrailingSlashes(value) {
  let end = value.length;
  while (end > 0 && value[end - 1] === '/') end--;
  return value.slice(0, end);
}

/** `checked`: tools that only read, or refuse to write a file changed since it was read. Tasks using only them may share files. */
function conflicts(a, b, checked) {
  const sharing = [a, b].every(task => task.tools.length && task.tools.every(id => checked.has(id)));
  const held = keys => sharing ? keys.filter(key => key === '*' || key.startsWith('thread/')) : keys;
  return held(a.resources.write).some(key =>
    [...b.resources.read, ...b.resources.write].some(other => overlaps(key, other))) ||
    held(b.resources.write).some(key => [...a.resources.read, ...a.resources.write].some(other => overlaps(key, other)));
}

/**
 * Derive the scheduling fields (agent, dispatch_tool) from the JSON `transport` of a
 * contract task. A retained thread is an exclusive resource: never two concurrent
 * mutations of the same conversation. Legacy tasks without `transport` pass through.
 */
function normalizeJob(task) {
  const transport = task.transport;
  if (transport === undefined) return task;
  if (!transport || typeof transport !== 'object' || Array.isArray(transport)) {
    throw new TypeError(`Invalid transport: ${task.id}`);
  }
  const result = { ...task };
  if (transport.kind === 'agent' || transport.kind === 'thread') {
    result.agent = transport.agent;
    result.dispatch_tool = transport.dispatch_tool;
    if (transport.kind === 'thread' && typeof transport.thread_id === 'string' &&
        Array.isArray(task.resources?.write)) {
      result.resources = { ...task.resources, write: [...task.resources.write, `thread/${transport.thread_id}`] };
    }
  } else if (transport.kind === 'mcp' || transport.kind === 'direct') {
    if (!Array.isArray(task.tools) || !task.tools.includes(transport.tool)) {
      throw new Error(`Transport tool must be listed in tools: ${task.id}`);
    }
    result.agent = null;
    result.dispatch_tool = undefined;
  } else {
    throw new Error(`Unknown transport kind: ${task.id}`);
  }
  return result;
}

function validateJob(task, tasks) {
  ids(task.depends_on, 'depends_on');
  ids(task.tools, 'task tools');
  if (!taskStates.has(task.state)) throw new Error(`Invalid task state: ${task.id}`);
  if (task.agent !== null && (typeof task.agent !== 'string' || !task.agent.trim())) {
    throw new TypeError(`Task requires an agent ID or null: ${task.id}`);
  }
  for (const key of ['read', 'write']) {
    ids(task.resources?.[key], `resources.${key}`);
    if (task.resources[key].some(resource =>
      resource.includes('\\') || resource.split('/').some(part => part === '.' || part === '..'))) {
      throw new Error(`Resources must be normalized: ${task.id}`);
    }
  }
  if (task.depends_on.some(id => !tasks.has(id))) throw new Error(`Unknown dependency: ${task.id}`);
}

function orderJobs(work) {
  const byId = new Map(work.map(task => [task.id, task]));
  const visiting = new Set();
  const visited = new Set();
  const ordered = [];
  function visit(task) {
    if (visiting.has(task.id)) throw new Error('Dependency cycle');
    if (visited.has(task.id)) return;
    visiting.add(task.id);
    task.depends_on.forEach(id => visit(byId.get(id)));
    visiting.delete(task.id);
    visited.add(task.id);
    ordered.push(task);
  }
  work.forEach(visit);
  return ordered;
}

function toolBlocker(task, agents, tools, self) {
  let registry = tools;
  if (task.agent !== null) {
    const agent = agents.get(task.agent);
    const dispatch = tools.get(task.dispatch_tool);
    if (!agent || task.agent === self || agent.scope === 'general_orchestration') {
      return 'unavailable_worker';
    }
    if (agent.tools_complete !== true) return 'unknown_worker_tools';
    if (dispatch?.scope !== 'delegation' || dispatch.authorized !== true) {
      return 'unavailable_dispatch_tool';
    }
    registry = inventory(agent.tools, `worker ${task.agent} tool`);
  }
  if (task.tools.some(id => registry.get(id)?.authorized !== true)) {
    return 'unavailable_or_unauthorized_tool';
  }
  return null;
}

function prerequisiteRejected(task, blocked) {
  return ['partial', 'blocked', 'error'].includes(task.state) ||
    (task.state === 'ok' && task.acceptance_verified !== true) ||
    blocked.some(item => item.id === task.id);
}

function classifyJob(task, context) {
  if (task.state === 'running' || (task.state === 'ok' && task.acceptance_verified === true)) {
    return { kind: 'ignore' };
  }
  if (task.state !== 'pending') {
    return { kind: 'blocked', reason: task.state === 'ok' ? 'acceptance_unverified' : task.state };
  }
  const reason = toolBlocker(task, context.agents, context.tools, context.self);
  if (reason) return { kind: 'blocked', reason };
  const dependencies = task.depends_on.map(id => context.byId.get(id));
  if (dependencies.some(dep => prerequisiteRejected(dep, context.blocked))) {
    return { kind: 'blocked', reason: 'prerequisite_not_accepted' };
  }
  if (dependencies.some(dep => dep.state !== 'ok')) {
    return { kind: 'waiting', reason: 'dependencies_pending' };
  }
  if (context.running.length + context.launch.length >= context.limit) {
    return { kind: 'waiting', reason: 'concurrency_limit' };
  }
  if ([...context.running, ...context.launch].some(other => conflicts(task, other, context.checked))) {
    return { kind: 'waiting', reason: 'resource_conflict' };
  }
  return { kind: 'launch' };
}

function batchStatus(launch, running, waiting, blocked) {
  if (launch.length) return 'ready';
  if (running.length) return 'waiting';
  if (blocked.length) return 'blocked';
  if (waiting.length) return 'waiting';
  return 'complete';
}

function batchMode(launch, running) {
  if (!launch.length) return 'none';
  return launch.length > 1 || running.length ? 'parallel' : 'sequential';
}

/**
 * Who executes each launched task.
 * - lead / direct: AI-KIDO dispatches with its own tools.
 * - collaborate: the native orchestrator stays in charge and receives the JSON plan
 *   (guide + delegate). AI-KIDO executes direct tool calls itself and TAKES OVER a parallel
 *   batch only when the native one is verified unable to parallelize while AI-KIDO verifiably can.
 *   Unknown native capability never triggers a takeover (fail closed).
 */
function assignExecutors(launch, running, gate, supportsParallel) {
  const parallel = launch.length > 1 || (launch.length > 0 && running.length > 0);
  const nativeParallel = gate.native_orchestrator?.supports_parallel ?? null;
  return launch.map(task => {
    if (gate.coordination !== 'collaborate') return { id: task.id, executor: 'aikido', reason: 'own_dispatch' };
    if (task.agent === null) return { id: task.id, executor: 'aikido', reason: 'direct_tool' };
    if (parallel && nativeParallel === false && supportsParallel) {
      return { id: task.id, executor: 'aikido', reason: 'takeover_parallel' };
    }
    return { id: task.id, executor: 'native',
      reason: parallel && nativeParallel !== true ? 'native_parallel_unverified' : 'native_delegation' };
  });
}

export function nextBatch(snapshot, plan, config = policy) {
  const gate = activation(snapshot, config);
  if (typeof snapshot.supports_parallel !== 'boolean' && gate.coordination !== 'direct') {
    throw new TypeError('supports_parallel must be a verified boolean');
  }
  const supportsParallel = snapshot.supports_parallel === true && gate.coordination !== 'direct';
  const agents = inventory(Array.isArray(snapshot.agents) ? snapshot.agents : [], 'agent');
  const tools = inventory(Array.isArray(snapshot.tools) ? snapshot.tools : [], 'tool');
  const tasks = inventory(plan?.tasks, 'task');
  const work = [...tasks.values()].map(task => normalizeJob({ ...task, state: task.state ?? 'pending' }));
  work.forEach(task => validateJob(task, tasks));
  const ordered = orderJobs(work);
  const byId = new Map(work.map(task => [task.id, task]));
  const running = work.filter(task => task.state === 'running');
  const launch = [];
  const waiting = [];
  const blocked = [];
  const profile = hostProfile(snapshot, config);
  const configuredLimit = integer(config.limits.max_parallel_tasks, 'max_parallel_tasks', 1);
  const limit = supportsParallel ? Math.min(configuredLimit,
    profile?.max_parallel_tasks === undefined ? configuredLimit
      : integer(profile.max_parallel_tasks, 'host max_parallel_tasks', 1)) : 1;
  const checked = new Set(ids(snapshot.checked_tools ?? [], 'checked_tools'));
  const context = { agents, tools, byId, running, launch, blocked, limit, checked, self: config.activation.self };
  for (const task of ordered) {
    const decision = classifyJob(task, context);
    if (decision.kind === 'launch') launch.push(task);
    if (decision.kind === 'waiting') waiting.push({ id: task.id, reason: decision.reason });
    if (decision.kind === 'blocked') blocked.push({ id: task.id, reason: decision.reason });
  }
  return {
    status: batchStatus(launch, running, waiting, blocked),
    mode: batchMode(launch, running),
    coordination: gate.coordination,
    launch: launch.map(task => task.id),
    assignments: assignExecutors(launch, running, gate, supportsParallel).map(assignment => {
      const task = launch.find(item => item.id === assignment.id);
      if (!profile || task.agent === null || task.dispatch_tool !== profile.dispatch_tool) return assignment;
      const persona = task.transport?.persona ?? task.persona ?? task.agent;
      const agentType = profile.agent_types.includes(task.agent)
        ? task.agent : personaAgentType(persona, profile);
      if (task.transport?.kind === 'thread' && task.transport.thread_id && agentType !== task.agent) {
        return assignment;
      }
      if (!agentType || toolBlocker({ ...task, agent: agentType }, agents, tools, config.activation.self)) {
        return assignment;
      }
      return { ...assignment, dispatch_tool: task.dispatch_tool, agent_type: agentType };
    }),
    running: running.map(task => task.id), waiting, blocked
  };
}

// ---------------------------------------------------------------------------
// JSON contract validation (task-request/2 and task-result/1). No dependency, no eval.
// ---------------------------------------------------------------------------

export { validateRequest } from './exchange.mjs';
export function validateResult(result, request = null, config = policy) {
  return validateExchangeResult(result, request, config);
}

/** Parse a raw text reply; never evaluates it. */
export function parseResult(text, request = null, config = policy) {
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return { valid: false, errors: [`result: not valid JSON (${error.message})`] };
  }
  return validateResult(value, request, config);
}

export function evaluate(snapshot, config = policy) {
  const gate = activation(snapshot, config);
  const profile = hostProfile(snapshot, config);
  return {
    ...gate,
    ...(profile ? { host_profile: { host: hostKey(snapshot),
      can_select_model: hostModelAllowed(snapshot, profile),
      dispatch_tool: profile.dispatch_tool, max_parallel_tasks: profile.max_parallel_tasks } } : {}),
    ...(snapshot.task ? { route: selectRoute(withHostModelPolicy(snapshot, profile), snapshot.task, config) } : {}),
    ...(snapshot.plan ? { schedule: nextBatch(snapshot, snapshot.plan, config) } : {}),
    ...(snapshot.request ? { request_validation: validateRequest(snapshot.request) } : {}),
    ...(Array.isArray(snapshot.results) ? {
      result_validation: snapshot.results.map(result => validateResult(result, snapshot.request ?? null, config))
    } : {})
  };
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const args = process.argv.slice(2);
    if (args.length && (args.length !== 2 || args[0] !== '--input')) {
      throw new Error('Usage: runtime.mjs [--input <snapshot.json>]');
    }
    const snapshot = JSON.parse(readFileSync(args.length ? args[1] : 0, 'utf8'));
    process.stdout.write(`${JSON.stringify(evaluate(snapshot))}\n`);
  } catch (error) {
    process.stderr.write(`${JSON.stringify({ status: 'error', error: error.message })}\n`);
    process.exitCode = 1;
  }
}
