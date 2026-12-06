const features = ['pool', 'state', 'retain', 'reset', 'peerMessaging', 'parallel', 'cancellation', 'persistence'];
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim() !== '';
const list = value => Array.isArray(value) && value.every(text) && new Set(value).size === value.length;

/** `ai-hub/2` vocabulary: eight capability families. Custom ids start with `x-`. */
export const HUB_FAMILIES = Object.freeze({
  models: ['chat', 'reasoning', 'tools', 'structured-output', 'embeddings', 'rerank', 'image-gen', 'image-in',
    'video-gen', 'video-in', 'speech-to-text', 'text-to-speech', 'realtime'],
  routing: ['fallback', 'strategy', 'cache', 'compression'],
  agents: ['custom-agents', 'workflows', 'background', 'sandbox', 'browser', 'browser-tests', 'parallel', 'cancellation', 'a2a'],
  tools: ['mcp-client', 'mcp-server', 'mcp-oauth', 'native-git', 'native-files', 'native-shell'],
  storage: ['project-files', 'git', 'artifacts', 'vector-memory', 'retention', 'residency'],
  publication: ['agents', 'skills', 'commands', 'workflows', 'mcp', 'context-files'],
  governance: ['sso', 'project-token', 'permissions', 'approvals', 'budgets', 'audit', 'zdr'],
  observability: ['usage', 'cost', 'traces', 'action-log'],
});
export const HUB_STATES = Object.freeze(['declared', 'verified', 'degraded', 'unavailable', 'unknown']);
const entryKeys = ['id', 'state', 'checkedAt', 'method', 'detail', 'limits', 'formats', 'scope'];
const isoDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value));

function validateFamilies(families, profile, errors) {
  if (!object(families)) { errors.push('hub.families: object required'); return; }
  for (const key of Object.keys(families)) if (!Object.hasOwn(HUB_FAMILIES, key)) errors.push(`hub.families.${key}: unknown family`);
  for (const [family, known] of Object.entries(HUB_FAMILIES)) {
    const entries = families[family];
    if (!Array.isArray(entries)) { errors.push(`hub.families.${family}: array required`); continue; }
    const seen = new Set();
    entries.forEach((entry, index) => {
      const path = `hub.families.${family}[${index}]`;
      if (!object(entry)) { errors.push(`${path}: object required`); return; }
      for (const key of Object.keys(entry)) if (!entryKeys.includes(key)) errors.push(`${path}.${key}: unknown key`);
      if (!text(entry.id) || !(known.includes(entry.id) || /^x-[a-z0-9][a-z0-9-]{0,62}$/.test(entry.id))) errors.push(`${path}.id: known id or x- prefix`);
      else if (seen.has(entry.id)) errors.push(`${path}.id: duplicate`);
      else seen.add(entry.id);
      if (!HUB_STATES.includes(entry.state)) errors.push(`${path}.state: ${HUB_STATES.join('|')}`);
      if (['verified', 'degraded'].includes(entry.state) && !(isoDate(entry.checkedAt) && text(entry.method))) errors.push(`${path}: verified or degraded requires checkedAt and method`);
      if (entry.checkedAt !== undefined && !isoDate(entry.checkedAt)) errors.push(`${path}.checkedAt: ISO date`);
      if (entry.method !== undefined && !text(entry.method)) errors.push(`${path}.method: nonempty string`);
      if (entry.detail !== undefined && !(typeof entry.detail === 'string' && entry.detail.length <= 500)) errors.push(`${path}.detail: string up to 500`);
      if (entry.limits !== undefined && !(object(entry.limits) && Object.values(entry.limits).every(value => Number.isFinite(value) && value >= 0))) errors.push(`${path}.limits: nonnegative numbers`);
      if (family === 'publication') {
        if (entry.state !== 'unavailable' && !(list(entry.formats) && entry.formats.length)) errors.push(`${path}.formats: accepted formats required`);
        if (entry.scope !== undefined && !['project', 'group', 'organization'].includes(entry.scope)) errors.push(`${path}.scope: project|group|organization`);
      } else if (entry.formats !== undefined || entry.scope !== undefined) errors.push(`${path}: formats and scope are publication-only`);
    });
  }
  // The worker pool and the agents family describe the same host: they must not contradict each other.
  const usable = id => (Array.isArray(families.agents) ? families.agents : []).some(entry => entry?.id === id && ['verified', 'degraded', 'declared'].includes(entry.state));
  for (const feature of ['parallel', 'cancellation']) {
    if (usable(feature) && profile.capabilities?.[feature] === false) errors.push(`hub.families.agents.${feature}: contradicts hub.capabilities.${feature}`);
  }
}

function shape(value, keys, path, errors) {
  if (!object(value)) { errors.push(`${path}: object required`); return false; }
  for (const key of keys) if (!Object.hasOwn(value, key)) errors.push(`${path}.${key}: required`);
  for (const key of Object.keys(value)) if (!keys.includes(key)) errors.push(`${path}.${key}: unknown key`);
  return true;
}

export function validateHubProfile(profile, projectId) {
  const errors = [];
  const version = object(profile) && profile.version === 2 ? 2 : 1;
  const keys = ['version', 'id', 'kind', 'contracts', 'capabilities', 'limits', 'tools', 'scope', ...(version === 2 ? ['families'] : [])];
  if (!shape(profile, keys, 'hub', errors)) {
    return { valid: false, errors };
  }
  if (profile.version !== 1 && profile.version !== 2) errors.push('hub.version: must be 1 or 2');
  if (!text(profile.id)) errors.push('hub.id: nonempty string');
  if (!['core', 'local', 'external'].includes(profile.kind)) errors.push('hub.kind: core|local|external');
  const contracts = Array.isArray(profile.contracts) ? profile.contracts : [];
  const toolIds = Array.isArray(profile.tools) ? profile.tools : [];
  if (!list(profile.contracts) || !contracts.includes(`ai-hub/${version}`)) errors.push(`hub.contracts: ai-hub/${version} required`);
  if (!list(profile.tools)) errors.push('hub.tools: unique nonempty strings');
  if (shape(profile.scope, ['projectId'], 'hub.scope', errors)) {
    if (!text(profile.scope.projectId)) errors.push('hub.scope.projectId: nonempty string');
    if (projectId !== undefined && profile.scope.projectId !== projectId) errors.push('hub.scope.projectId: wrong project');
  }
  if (shape(profile.limits, ['maxWorkers', 'maxParallel'], 'hub.limits', errors)) {
    for (const key of ['maxWorkers', 'maxParallel']) {
      if (!Number.isSafeInteger(profile.limits[key]) || profile.limits[key] < 1 || profile.limits[key] > 100) {
        errors.push(`hub.limits.${key}: integer 1..100`);
      }
    }
    if (profile.limits.maxParallel > profile.limits.maxWorkers) errors.push('hub.limits: parallel exceeds workers');
  }
  if (shape(profile.capabilities, features, 'hub.capabilities', errors)) {
    for (const key of features) {
      if (typeof profile.capabilities[key] !== 'boolean') errors.push(`hub.capabilities.${key}: boolean required`);
    }
    const caps = profile.capabilities;
    if (!caps.pool && features.slice(1).some(key => caps[key] === true)) errors.push('hub.capabilities: worker features require pool');
    if (caps.parallel && !(profile.limits?.maxParallel > 1)) errors.push('hub.capabilities.parallel: concurrency must exceed 1');
    if (!caps.parallel && profile.limits?.maxParallel !== 1) errors.push('hub.limits.maxParallel: disabled parallel requires 1');
    if (caps.pool && !['task-request/2', 'task-result/1'].every(id => contracts.includes(id))) {
      errors.push('hub.contracts: pool requires task-request/2 and task-result/1');
    }
    const requiredTools = {
      pool: ['agent_pool_spawn', 'agent_pool_status', 'agent_pool_wait', 'agent_pool_accept'],
      state: ['agent_pool_status'],
      retain: ['agent_pool_resume'],
      reset: ['agent_pool_reset'],
      peerMessaging: ['agent_pool_send', 'agent_pool_receive'],
      cancellation: ['agent_pool_close'],
    };
    for (const [capability, tools] of Object.entries(requiredTools)) {
      if (caps[capability] === true && !tools.every(id => toolIds.includes(id))) {
        errors.push(`hub.capabilities.${capability}: corresponding tools absent`);
      }
    }
    if (caps.retain && !caps.state || caps.reset && !caps.state || caps.persistence && !caps.state) {
      errors.push('hub.capabilities: retain/reset/persistence require state');
    }
  }
  if (version === 2) validateFamilies(profile.families, profile, errors);
  return { valid: errors.length === 0, errors };
}

export function negotiateHubProfile(profile, { projectId, supported, authorizedTools } = {}) {
  const checked = validateHubProfile(profile, projectId);
  if (!checked.valid) throw new Error(`Invalid AI Hub profile: ${checked.errors.join('; ')}`);
  const tools = profile.tools.filter(id => authorizedTools?.includes(id));
  const capabilities = Object.fromEntries(features.map(key => [key, profile.capabilities[key] && supported?.[key] === true]));
  const bindings = {
    pool: ['agent_pool_spawn', 'agent_pool_status', 'agent_pool_wait', 'agent_pool_accept'],
    state: ['agent_pool_status'], retain: ['agent_pool_resume'], reset: ['agent_pool_reset'],
    peerMessaging: ['agent_pool_send', 'agent_pool_receive'], cancellation: ['agent_pool_close'],
  };
  for (const [key, required] of Object.entries(bindings)) {
    capabilities[key] &&= required.every(id => tools.includes(id));
  }
  for (const key of features.slice(1)) capabilities[key] &&= capabilities.pool;
  for (const key of ['retain', 'reset', 'persistence']) capabilities[key] &&= capabilities.state;
  const enabledBindings = new Set(Object.entries(bindings).flatMap(([key, ids]) => capabilities[key] ? ids : []));
  const allBindings = new Set(Object.values(bindings).flat());
  return { capabilities, tools: tools.filter(id => !allBindings.has(id) || enabledBindings.has(id)), limits: {
    maxWorkers: profile.limits.maxWorkers,
    maxParallel: capabilities.parallel ? profile.limits.maxParallel : 1,
  } };
}
