// Local life of a card, for the coding CLI that does the work: what can start now, start, deliver with proofs, finish on a
// scored review. Each command can be run again after an interruption; each one keeps card state and workflow step together.
import { planTaskStarts, touchesOverlap } from './parallel-plan.mjs';
import { workflowGraph } from './workflow.mjs';

export const PASSING_SCORE = 6;

function fail(code, message, details) {
  throw Object.assign(new Error(message), { code, ...(details === undefined ? {} : { details }) });
}

const definitionOf = (store, task) => (task.workflowId ? store.getWorkflow(task.workflowId, task.workflowVersion)?.definition : undefined);
const revisionOf = task => ({ expectedRevision: task.revision });

/** `human` when the card, its workflow default or an approval step asks for a person; `automated` otherwise. */
export function reviewMode(store, task) {
  const definition = definitionOf(store, task);
  if (task.labels?.includes('review:human') || definition?.states?.some(state => state.type === 'approval')) return 'human';
  if (task.labels?.includes('review:automated')) return 'automated';
  return definition?.defaults?.review ?? 'automated';
}

/** Shortest list of steps from the card's step to the first one that matches; [] when it is there, undefined when out of reach. */
function pathTo(graph, from, matches) {
  const queue = [[from]], seen = new Set([from]);
  while (queue.length) {
    const path = queue.shift(), last = path.at(-1);
    if (matches(graph.states.get(last))) return path.slice(1);
    for (const target of graph.targets(last)) if (!seen.has(target)) { seen.add(target); queue.push([...path, target]); }
  }
  return undefined;
}

function moveTo(store, task, matches, required = false) {
  const definition = definitionOf(store, task);
  if (!definition) return task;
  const path = pathTo(workflowGraph(definition), task.stepId, matches);
  if (!path && required) fail('workflow_transition', `No way from step ${task.stepId} to a successful end`);
  return (path ?? []).reduce((current, toStepId) => store.advanceWorkflow(current.id, { toStepId }, revisionOf(current)), task);
}
const stage = name => state => state?.stage === name;

const missingProofs = task => (task.acceptanceCriteria ?? []).filter(id => !task.verifications?.[id]?.evidence);
const rejections = (store, id) => store.events.filter(event => event.operation === 'task.accepted'
  && event.data.task.id === id && event.data.task.acceptance.accepted === false).length;

/** What the lead agent of a card needs, and nothing else. */
export function cardBrief(store, task) {
  const results = (task.predecessors?.items ?? []).map(({ taskId }) => store.getTask(taskId))
    .filter(card => card?.summary).map(({ id, title, summary }) => ({ id, title, summary }));
  return { id: task.id, title: task.title, ...(task.prompt ? { prompt: task.prompt } : {}),
    acceptanceCriteria: task.acceptanceCriteria ?? [], ...(task.touches?.length ? { touches: task.touches } : {}),
    ...(task.inputRefs?.length ? { inputRefs: task.inputRefs } : {}), ...(results.length ? { results } : {}),
    ...(task.waitingReason?.detail ? { rejected: task.waitingReason.detail } : {}), review: reviewMode(store, task) };
}

/**
 * Cards that can start now. `together` are launched at the same time; `after` share files with the cards of their
 * `waitsFor`, running or launched before them, and start as soon as those are finished; `unknown` have no `touches`, so
 * nothing says they can run beside the others; `rejected` go back to work with `task start`. With `checkedWrites`
 * (see `planTaskStarts`) files hold no card back.
 */
export function nextCards(store, { backlogId, checkedWrites = false } = {}) {
  const cards = store.listTasks({ backlogId }).filter(task => !task.archivedAt);
  const running = cards.filter(task => task.state === 'running');
  const now = Date.now();
  const open = cards.filter(task => ['backlog', 'ready'].includes(task.state) && !(Date.parse(task.scheduledAt ?? task.notBefore ?? '') > now));
  const blocked = open.map(task => ({ id: task.id, title: task.title, by: store.blockingDependencies(task) })).filter(item => item.by.length);
  const free = open.filter(task => !blocked.some(item => item.id === task.id))
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || (a.order ?? 0) - (b.order ?? 0));
  const line = task => ({ id: task.id, title: task.title });
  const known = free.filter(task => checkedWrites || task.touches?.length);
  // Running cards that hold the files of a card; the cards they hold are planned last, so that they delay no other.
  const holders = new Map(known.map(task => [task.id, checkedWrites ? [] : running.filter(card =>
    (card.touches ?? []).some(a => task.touches.some(b => touchesOverlap(a, b)))).map(card => card.id)]));
  const held = task => holders.get(task.id).length > 0;
  const plan = planTaskStarts([...known.filter(task => !held(task)), ...known.filter(held)].map(({ id, touches }) => ({ id, touches })), { checkedWrites });
  const waits = new Map(plan.starts.map(({ id, after }) => [id, [...holders.get(id), ...after]]));
  const starting = task => !waits.get(task.id).length;
  const human = cards.filter(task => task.state === 'review' && reviewMode(store, task) === 'human' && !task.acceptance?.accepted);
  const rejected = cards.filter(task => task.state === 'waiting' && task.waitingReason?.type === 'approval' && reviewMode(store, task) === 'automated');
  return { together: known.filter(starting).map(line), after: known.filter(task => !starting(task)).map(task => ({ ...line(task), waitsFor: waits.get(task.id) })),
    unknown: free.filter(task => !known.includes(task)).map(line), running: running.map(line), blocked, rejected: rejected.map(line),
    toReview: cards.filter(task => task.state === 'review' && !human.includes(task)).map(line), waitingForPerson: human.map(line) };
}

/** Backlog, ready or rejected card → running, on the workflow step that does the work. Answers with the brief of its agent. */
export function startCard(store, id) {
  let task = store.requireTask(id);
  const brief = cardBrief(store, task);
  if (task.state === 'waiting') {
    if (task.waitingReason?.type !== 'approval') fail('not_startable', `Card is waiting: ${task.waitingReason?.detail ?? 'no reason'}; use task resume`);
    const most = task.retryPolicy?.maxAttempts;
    if (most && rejections(store, id) >= most) fail('retries_exhausted', `Rejected ${most} times; the card needs a decision`);
    if (brief.review === 'human') fail('human_review', 'A person rejected this card: use task resume --acknowledge-rejection with their agreement');
    task = store.transitionTask(id, { to: 'ready' }, { ...revisionOf(task), acknowledgeRejection: true });
  }
  if (task.state === 'backlog') {
    const by = store.blockingDependencies(task);
    if (by.length) fail('dependency_blocked', `Card waits for: ${by.join(', ')}`, by);
    task = store.transitionTask(id, { to: 'ready' }, revisionOf(task));
  }
  if (task.state === 'ready') task = store.transitionTask(id, { to: 'running' }, revisionOf(task));
  if (task.state !== 'running') fail('not_startable', `Card is ${task.state}`);
  task = moveTo(store, task, stage('dispatch'));
  return { task, brief };
}

/** Proofs, summary, then review once every criterion has its proof. `proofs` is { criterionId: evidence }. */
export function deliverCard(store, id, { summary, proofs = {} } = {}) {
  let task = store.requireTask(id);
  if (!['running', 'review'].includes(task.state)) fail('not_running', `Card is ${task.state}; start it first`);
  if (!proofs || typeof proofs !== 'object' || Array.isArray(proofs)) fail('validation', 'proofs must be { "<criterion id>": "<evidence>" }');
  const foreign = Object.keys(proofs).filter(key => !task.acceptanceCriteria.includes(key));
  if (foreign.length) fail('validation', `Unknown acceptance criteria: ${foreign.join(', ')}`, foreign);
  for (const [criterion, evidence] of Object.entries(proofs)) task = store.recordVerification(id, criterion, evidence, revisionOf(task));
  if (summary !== undefined && summary !== task.summary) task = store.updateTask(id, { summary }, revisionOf(task));
  const missing = missingProofs(task);
  if (!missing.length && task.state === 'running') {
    task = store.transitionTask(id, { to: 'review' }, revisionOf(task));
    task = moveTo(store, task, stage('verify'));
  }
  return { task, missing, review: reviewMode(store, task) };
}

/**
 * Closes a delivered card. Automated review: a score out of 10, accepted from 6, else sent back to work. Human review:
 * only with `personSaid`, the words by which the person accepted.
 */
export function finishCard(store, id, { score, reason, personSaid } = {}) {
  let task = store.requireTask(id);
  if (task.state === 'done') return { task, accepted: true };
  if (task.state !== 'review') fail('not_delivered', `Card is ${task.state}; deliver it first`);
  if (!task.acceptance.accepted) {
    const missing = missingProofs(task);
    if (missing.length) fail('criteria_unverified', `Criteria without proof: ${missing.join(', ')}`, missing);
    let verdict;
    if (reviewMode(store, task) === 'human') {
      if (!personSaid) fail('human_review', 'This card is accepted by a person: --person-said "<their words>"');
      verdict = { accepted: true, reason: `Person: ${personSaid}` };
    } else {
      if (!Number.isFinite(score) || score < 0 || score > 10) fail('usage', 'Automated review needs --score 0..10');
      if (!reason) fail('usage', 'Automated review needs --reason with the verdict and its checks');
      verdict = { accepted: score >= PASSING_SCORE, reason: `Automated review ${score}/10: ${reason}` };
    }
    task = store.acceptTask(id, verdict, revisionOf(task));
    if (!verdict.accepted) return { task, accepted: false, next: `task start ${id}` };
  }
  task = moveTo(store, task, state => state?.type === 'terminal' && (state.outcome ?? 'success') === 'success', true);
  task = store.transitionTask(id, { to: 'done' }, revisionOf(task));
  return { task, accepted: true };
}
