// Pass a card between workflows (Pilotage PIL-34, enchainements § 2). Pure preview shared by every host: proposed
// equivalent states (never applied on their own), reused outputs, work redone, capabilities gained or lost, criteria
// added, downstream cards touched. Its digest must be confirmed: a stale preview refuses the move.
import { hashWorkflow } from './index.mjs';
import { workflowGraph } from './workflow.mjs';

/** States in breadth-first order from the entry: "earlier" means a smaller index. */
export function stateOrder(definition) {
  const { entry, states, targets } = workflowGraph(definition);
  const order = [], queue = [entry];
  while (queue.length) {
    const id = queue.shift();
    if (!states.has(id) || order.includes(id)) continue;
    order.push(id);
    queue.push(...targets(id));
  }
  return order;
}

function capabilities(definition) {
  const found = new Set(definition?.defaults?.agent ? [`agent:${definition.defaults.agent}`] : []);
  for (const state of definition?.states ?? []) {
    if (state.type !== 'task') continue;
    if (state.agent) found.add(`agent:${state.agent}`);
    for (const [kind, list] of [['tool', state.tools], ['skill', state.skills]]) if (Array.isArray(list)) for (const item of list) found.add(`${kind}:${item}`);
    for (const server of state.mcp?.servers ?? []) found.add(`mcp:${server}`);
  }
  return found;
}

const kindOf = state => state.type === 'task' ? `task:${state.stage ?? 'dispatch'}` : state.type;

/**
 * Preview of a move (`kind: 'move'`, another workflow, same card) or a return (`kind: 'return'`, earlier state of the
 * same workflow). `card` carries stepId, acceptance and executionStatus; `dependents` lists downstream card ids.
 */
export function previewWorkflowMove({ card, from, to, entry, kind = 'move', dependents = [] }) {
  if (kind !== 'move' && kind !== 'return') throw new Error('kind must be move or return');
  const target = kind === 'return' ? from : to;
  if (!target) throw new Error('Target workflow missing');
  const step = entry ?? target.entry;
  const state = target.states.find(item => item.id === step);
  if (!state) throw new Error(`Unknown state ${step} in ${target.id}`);
  if (state.type === 'terminal') throw new Error(`State ${step} is terminal: choose a state to work in`);
  const fromOrder = from ? stateOrder(from) : [];
  const toOrder = stateOrder(target);
  const current = fromOrder.indexOf(card.stepId);
  if (kind === 'return' && !(toOrder.indexOf(step) < current)) throw new Error(`Return needs an earlier state than ${card.stepId}`);
  const done = new Set(current < 0 ? [] : fromOrder.slice(0, current));
  const equivalents = [];
  const used = new Set();
  if (kind === 'move') {
    for (const item of target.states.filter(entry => entry.type !== 'terminal')) {
      const match = from?.states.find(other => other.id === item.id && !used.has(other.id))
        ?? from?.states.find(other => other.type !== 'terminal' && !used.has(other.id) && kindOf(other) === kindOf(item));
      if (!match) continue;
      used.add(match.id);
      equivalents.push({ from: match.id, to: item.id, reason: match.id === item.id ? 'same id' : 'same kind', applied: false });
    }
  }
  const reused = kind === 'move' ? equivalents.filter(pair => done.has(pair.from)).map(pair => pair.to) : [];
  const start = toOrder.indexOf(step);
  const end = kind === 'return' ? current : toOrder.length - 1;
  const redo = toOrder.slice(start, end + 1).filter(id => target.states.find(item => item.id === id)?.type !== 'terminal' && !reused.includes(id));
  const before = capabilities(from), after = capabilities(target);
  const fromIds = new Set((from?.states ?? []).map(item => item.id));
  const preview = {
    schemaVersion: 'workflow-move/1', kind, taskId: card.id,
    from: { workflowId: card.workflowId ?? null, version: card.workflowVersion ?? null, stepId: card.stepId ?? null },
    to: { workflowId: target.id, version: target.version, stepId: step },
    equivalents, reused, redo,
    capabilities: { gained: [...after].filter(item => !before.has(item)).sort(), lost: [...before].filter(item => !after.has(item)).sort() },
    criteria: { added: kind === 'move' ? target.states.filter(item => (item.type === 'approval' || item.stage === 'verify') && !fromIds.has(item.id)).map(item => item.id) : [] },
    dependents: [...dependents].sort(),
    acceptanceDropped: card.acceptance?.accepted === true,
    running: card.executionStatus === 'running',
  };
  return { ...preview, digest: hashWorkflow(preview) };
}
