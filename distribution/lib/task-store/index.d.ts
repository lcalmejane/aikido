export type TaskState = 'backlog' | 'ready' | 'running' | 'waiting' | 'review' | 'done' | 'cancelled';
export type ExecutionState = 'queued' | 'running' | 'idle' | 'interrupted' | 'closed';
export type TaskResultStatus = 'ok' | 'partial' | 'blocked' | 'error';
export type ScheduleStatus = 'intent-recorded' | 'requested' | 'acknowledged' | 'unavailable' | 'error';
export type HostIdentity = { hostId: string; connectionId: string; executorId: string };
export type HostCapabilityEvidence = {
  capability: 'task-scheduling';
  supported: boolean;
  verifiedAt: string;
  source: string;
};
export type ScheduleRegistration = {
  status: ScheduleStatus;
  correlationId: string | null;
  host: HostIdentity | null;
  capabilityEvidence: HostCapabilityEvidence | null;
  jobId: string | null;
  subscriptionId: string | null;
  error: { code: string; message: string } | null;
  requestedAt: string | null;
  acknowledgedAt: string | null;
};
/**
 * PIL-40 conditional predecessor (replaces `dependsOn` on cards). Without `until`: `integrated` when the upstream produced an
 * integration and the successor reads its files (`touches` overlap or unknown), else `accepted`. Default kind: order.
 */
export type PredecessorCondition = 'accepted' | 'integrated' | 'finished' | 'failed' | 'cancelled';
export type TaskPredecessor = {
  taskId: string;
  until?: PredecessorCondition;
  /** Seconds after the event before the condition is met. */
  delay?: number;
  kind?: 'order' | 'resource' | 'information';
  origin?: 'manual' | 'proposed' | 'plan';
  reason?: string;
};
export type TaskPredecessors = { join: 'all' | 'any'; items: TaskPredecessor[] };
/** Planned duration; absent means unknown and is never guessed. */
export type TaskEstimate = { value: number; unit: 'session' | 'minute'; source: 'manual' | 'measured' };
export type PredecessorChoice = 'unlink' | 'retry' | 'cancel';
export type PredecessorStatus = {
  join: 'all' | 'any';
  satisfied: boolean;
  items: Array<{ taskId: string; until: PredecessorCondition; kind: string; state: 'met' | 'waiting' | 'delayed' | 'impossible';
    wakeAt?: string; reason?: string; detail?: string; choices?: PredecessorChoice[] }>;
  blockers: string[];
  impossible: Array<{ taskId: string; until: string; reason: string; detail: string; choices: PredecessorChoice[] }>;
  wakeAt?: string;
};
export type TaskCardInput = {
  id?: string;
  title: string;
  /** Intégration des résultats des sous-tâches : à la fin de la tâche principale (défaut) ou en continu. */
  subtaskIntegration?: 'end' | 'continuous';
  summary?: string;
  prompt?: string;
  inputRefs?: Array<{ kind: string; id: string }>;
  labels?: string[];
  backlogId?: string;
  priority?: number;
  order?: number;
  state?: 'backlog' | 'ready';
  executionStatus?: ExecutionState;
  parentId?: string | null;
  /** Linked follow-up (PIL-34): card this one continues, separate history. */
  originTaskId?: string | null;
  predecessors?: TaskPredecessors;
  /** Planned paths, relative to the project. */
  touches?: string[];
  estimate?: TaskEstimate;
  /** Complexité déclarée ; absente = calculée (`auto`). */
  complexity?: "low" | "medium" | "high";
  relatedTo?: string[];
  workflowId?: string;
  workflowVersion?: string;
  workflowSha256?: string;
  planId?: string;
  stepId?: string;
  required?: boolean;
  acceptanceCriteria?: string[];
  hookPolicy?: 'inherit' | 'none';
  assignment?: Record<string, unknown>;
  retryPolicy?: { maxAttempts: number };
  dueAt?: string | null;
  notBefore?: string | null;
  scheduledAt?: string | null;
  timezone?: string | null;
};
export type ScheduleOutcome = {
  eventId: string;
  correlationId: string;
  status: Exclude<ScheduleStatus, 'intent-recorded'>;
  host?: HostIdentity | null;
  capabilityEvidence?: HostCapabilityEvidence;
  jobId?: string;
  subscriptionId?: string;
  error?: { code: string; message: string };
};
export type TaskResult = {
  status: TaskResultStatus;
  summary?: string;
  artifacts?: unknown[];
};
export type TaskActor = {
  id: string;
  type: 'human' | 'service' | 'host';
  scope?: { tenantId?: string; projectId?: string; sessionId?: string };
};
export type TaskCard = {
  schemaVersion: 'task-card/1';
  id: string;
  subtaskIntegration?: 'end' | 'continuous';
  workspaceId: string;
  ownerId: string;
  scope: { workspaceId: string; tenantId?: string; projectId?: string; sessionId?: string };
  /** Short per-project number (PIL-06); absent on cards written before it. */
  number?: number;
  /** Conversation that created the card; project-wide roles read it across conversations. */
  originSessionId?: string | null;
  /** True when a member reads another person card: prompt, context and raw result removed. */
  masked?: boolean;
  revision: number;
  createdAt: string;
  updatedAt: string;
  state: TaskState;
  executionStatus: ExecutionState;
  title: string;
  summary: string;
  prompt: string;
  parentId: string | null;
  predecessors: TaskPredecessors;
  dependencyProposals?: DependencyProposal[];
  touches?: string[];
  estimate?: TaskEstimate;
  /** Complexité déclarée ; absente = calculée (`auto`). */
  complexity?: "low" | "medium" | "high";
  /** Integration outcome recorded after an accepted run (PIL-39, read by `until: integrated`). */
  integration?: { state: string; detail?: string; recordedAt: string };
  relatedTo: string[];
  workflowId: string | null;
  workflowVersion: string | null;
  workflowSha256: string | null;
  planId: string | null;
  stepId: string | null;
  acceptanceCriteria: string[];
  acceptance: { accepted: boolean; reason: string | null; acceptedBy: string | null; acceptedAt: string | null };
  result: (TaskResult & { attemptId: string; recordedAt: string; late?: boolean }) | null;
  attempts: string[];
  attemptCount: number;
  scheduleRegistration: ScheduleRegistration | null;
  archivedAt: string | null;
  [key: string]: unknown;
};
export type TaskAttempt = {
  id: string;
  taskId: string;
  number: number;
  status: string;
  assignment: unknown;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  result: TaskResult | null;
  lease: { id: string; acquiredAt: string } | null;
};
export type WorkflowLabel = string | Record<string, string>;
export type WorkflowCondition = { attemptsBelow: number } | { path: string; equals?: unknown; notEquals?: unknown; in?: unknown[]; exists?: boolean };
export type WorkflowStateHook = { id: string; agent?: string | null; prompt?: string | null; script?: string | null; sha256?: string; version?: string; output?: string; onFailure?: string };
export type WorkflowState = { id: string; label?: WorkflowLabel; mode?: 'auto' | 'manual' } & (
  | { type: 'task'; stage?: 'plan' | 'dispatch' | 'verify'; agent?: string; prompt?: string; script?: string | null; mcp?: { mode: 'auto' | 'inherit' | 'list'; servers?: string[] };
      route?: 'inherit' | { connection?: string; model?: string; fallbacks?: { connection?: string; model?: string }[] };
      tools?: 'auto' | 'inherit' | string[]; skills?: 'auto' | 'inherit' | string[]; hooks?: { pre?: WorkflowStateHook[]; post?: WorkflowStateHook[] }; output?: { schema?: Record<string, unknown> }; next: string }
  | { type: 'choice'; branches?: Array<{ when: WorkflowCondition; to: string; label?: string }>; decide?: { agent: string; prompt: string; options: Array<{ id: string; to: string; label?: WorkflowLabel }> }; otherwise?: string }
  | { type: 'parallel'; branches: string[][]; join?: 'all' | 'any' | number; next: string }
  | { type: 'wait'; until?: string | Record<string, unknown>; next: string }
  | { type: 'approval'; approvers?: string[]; timeout?: string | number; next: string }
  | { type: 'terminal'; outcome?: 'success' | 'failure' | 'cancelled' });
export type WorkflowDefinition = {
  schemaVersion: 'workflow/2';
  id: string;
  version: string;
  publication?: 'draft' | 'testing' | 'published';
  label?: WorkflowLabel;
  description?: string;
  defaults?: { mode?: 'auto' | 'manual'; review?: 'automated' | 'human'; agent?: string; capabilities?: 'auto' | 'inherit' | 'list'; retries?: number };
  inputs?: Record<string, unknown>;
  entry: string;
  states: WorkflowState[];
  hooks?: Array<{ id: string; version: string; sha256: string; phase: string; state?: string; eventTypes?: string[] }>;
  limits?: Record<string, number | null>;
};
export type WorkflowPatchOp = { op: 'addState' | 'removeState' | 'renameState' | 'addTransition' | 'removeTransition'; id?: string; type?: string; label?: string; from?: string; to?: string; line?: number };
export type WorkflowChange = { op: 'add' | 'remove' | 'change'; path: string; before?: unknown; after?: unknown };
export type TaskEvent = {
  schemaVersion: 'task-event/1';
  eventId: string;
  taskId: string;
  attemptId?: string;
  origin: string;
  sequence?: number | string;
  revision?: number;
  timestamp: string;
  type: 'spawn' | 'start' | 'result' | 'reset' | 'close' | 'peer-message';
  payload: Record<string, unknown>;
  scope?: { workspaceId?: string; tenantId?: string; projectId?: string; sessionId?: string };
};
export type PoolEventResult = {
  duplicate: boolean;
  task: TaskCard | null;
  attempt?: TaskAttempt | null;
};
export type TaskStoreOptions = {
  workspacePath: string;
  actor: TaskActor;
  storeRoot?: string;
  projectTaskScope?: boolean;
  /** PIL-D17 role supplied by the authenticated host: owner (default, own cards), member (project read, own writes, others masked), admin (all). */
  access?: { role: TaskAccessRole };
  clock?: () => Date | string;
  idGenerator?: () => string;
  authorizedCommands?: string[];
  lockStaleCheck?: (lock: unknown) => boolean;
  /** Longest wait for the writer lock while a live process holds it; 0 (default) fails at once with `writer_locked`. */
  lockWaitMs?: number;
  /** Reads the journal without the writer lock; every write then fails with `read_only`. */
  readOnly?: boolean;
};
export class TaskStoreError extends Error {
  code: string;
  details?: unknown;
}
export class TaskStore {
  readonly workspacePath: string;
  readonly workspaceId: string;
  readonly storeRoot: string;
  readonly actor: TaskActor;
  getTask(id: string): TaskCard | null;
  blockingDependencies(task: { predecessors?: TaskPredecessors; touches?: string[] }): string[];
  predecessorStatus(task: { predecessors?: TaskPredecessors; touches?: string[] }): PredecessorStatus;
  linkPredecessor(id: string, predecessor: TaskPredecessor, options: { expectedRevision: number }): TaskCard;
  unlinkPredecessor(id: string, predecessorId: string, options: { expectedRevision: number }): TaskCard;
  studyDependencies(filter?: Record<string, unknown>): DependencyStudy;
  proposeDependency(input: DependencyProposalInput): { task: TaskCard; proposal: DependencyProposal };
  decideDependency(id: string, proposalId: string, decision: { accept: boolean; reason?: string }): TaskCard;
  recordIntegration(id: string, integration: { state: string; detail?: string }, options: { expectedRevision: number }): TaskCard;
  isTaskPurged(id: string): boolean;
  listTasks(filter?: Record<string, unknown>): TaskCard[];
  createTask(input: TaskCardInput, options?: Record<string, unknown>): TaskCard;
  updateTask(id: string, patch: Record<string, unknown>, options: { expectedRevision: number }): TaskCard;
  linkTasks(id: string, links: Record<string, unknown>, options: { expectedRevision: number }): TaskCard;
  transitionTask(id: string, change: { to: TaskState; reason?: unknown }, options: {
    expectedRevision: number; causationId?: string; rootEventId?: string; hookDepth?: number;
    acknowledgeRejection?: boolean;
    beforeHookResults?: Array<{ id: string; version: string; sha256: string; allow: boolean; reason?: string; commands?: unknown[] }>;
  }): TaskCard;
  advanceWorkflow(id: string, change: { toStepId: string }, options: {
    expectedRevision: number;
    beforeHookResults?: Array<{ id: string; version: string; sha256: string; allow: boolean; reason?: string; commands?: unknown[] }>;
  }): TaskCard;
  startAttempt(id: string, assignment: unknown, options: { expectedRevision: number; idempotencyKey?: string }): { task: TaskCard; attempt: TaskAttempt };
  prepareDispatch(input: {
    taskInput: TaskCardInput;
    parentTaskId?: string;
    assignment?: unknown;
    idempotencyKey: string;
    expectedParentRevision?: number;
  }): { task: TaskCard; attempt: TaskAttempt };
  markAttemptStarted(taskId: string, attemptId: string, options: { leaseId?: string; expectedRevision: number }): { task: TaskCard; attempt: TaskAttempt };
  recordAttemptResult(taskId: string, attemptId: string, result: TaskResult): { task: TaskCard; attempt: TaskAttempt };
  acceptTask(id: string, acceptance: { accepted: boolean; reason?: string }, options: {
    expectedRevision: number; eventId?: string;
  }): TaskCard;
  recordExecutionEvent(event: Omit<TaskEvent, 'schemaVersion'> & { schemaVersion?: string }): PoolEventResult;
  recordPoolEvent(event: TaskEvent): PoolEventResult;
  scheduleTask(id: string, schedule: { scheduledAt: string; timezone: string; notBefore?: string; dueAt?: string; policy?: string }, options: { expectedRevision: number }): TaskCard;
  recordScheduleOutcome(id: string, outcome: ScheduleOutcome, options: { expectedRevision: number }): { duplicate: boolean; task: TaskCard };
  unscheduleTask(id: string, options: { expectedRevision: number }): TaskCard;
  pauseTask(id: string, options: { expectedRevision: number; reason?: string }): TaskCard;
  resumeTask(id: string, options: { expectedRevision: number; scheduledAt?: string; acknowledgeRejection?: boolean }): TaskCard;
  cancelTask(id: string, options: { expectedRevision: number; reason?: unknown }): TaskCard;
  createPlan(plan: Record<string, unknown>, options?: { workflowId?: string; workflowVersion?: string }): Record<string, unknown>;
  updatePlan(id: string, patch: Record<string, unknown>, options: { expectedRevision: number }): Record<string, unknown>;
  getPlan(id: string): Record<string, unknown> | null;
  listPlans(): Record<string, unknown>[];
  instantiatePlan(id: string, options?: {
    workflowId?: string; workflowVersion?: string; authorized?: boolean; expectedRevision?: number;
  }): { plan: Record<string, unknown>; tasks: TaskCard[] };
  registerWorkflow(definition: WorkflowDefinition): { id: string; version: string; sha256: string; definition: WorkflowDefinition };
  getWorkflow(id: string, version?: string): { id: string; version: string; sha256: string; definition: WorkflowDefinition } | null;
  listWorkflows(): Array<{ id: string; version: string; sha256: string }>;
  dispatchDue(options?: { now?: string; dryRun?: true; includeMissed?: boolean }): {
    eligible: TaskCard[];
    blocked: Array<Record<string, unknown>>;
    missed: Array<Record<string, unknown>>;
  };
  dispatchDue(options: { now?: string; dryRun: false; includeMissed?: boolean }): never;
  listPendingHookInvocations(): Array<Record<string, unknown>>;
  listPendingHookCommands(): Array<Record<string, unknown>>;
  applyHookCommands(intentId: string, commands: Array<Record<string, unknown>>, options: {
    authorize: (intent: Record<string, unknown>, command: Record<string, unknown>) => boolean;
  }): Record<string, unknown>;
  recordVerification(id: string, criterionId: string, evidence: string, options: { expectedRevision: number }): TaskCard;
  archiveTask(id: string, options: { expectedRevision: number }): TaskCard;
  restoreTask(id: string, options: { expectedRevision: number }): TaskCard;
  previewPurge(filter?: { taskId?: string; before?: string; workflowId?: string; backlogId?: string }): Record<string, unknown>;
  confirmPurge(token: string): { purged: string[]; tombstones: unknown[] };
  reconcile(): Record<string, number>;
  doctor(): Record<string, unknown>;
  close(): void;
}
export const TASK_STORE_SCHEMA: 'task-store/1';
export const TASK_CARD_SCHEMA: 'task-card/1';
export const WORKFLOW_SCHEMA: 'workflow/2';
export const BUILTIN_WORKFLOW_VERSION: '2.0.0';
export const TASK_EVENT_SCHEMA: 'task-event/1';
export const PRIVATE_PLAN_IMPORT_REF_KIND: 'aikido-legacy-plan-sha256';
export const TASK_RESULT_STATUSES: readonly TaskResultStatus[];
export type TaskAccessRole = "owner" | "member" | "admin";
export const TASK_ACCESS_ROLES: readonly TaskAccessRole[];
export const TASK_STATES: readonly TaskState[];
export const PREDECESSOR_CONDITIONS: readonly PredecessorCondition[];
export const PREDECESSOR_KINDS: readonly ('order' | 'resource' | 'information')[];
export const EXECUTION_STATES: readonly ExecutionState[];
export const SCHEDULE_STATUSES: readonly ScheduleStatus[];
export const HOOK_COMMAND_TYPES: readonly string[];
export type DependencyProposalType = 'order' | 'resource' | 'information';
export interface DependencyProposalInput { from: string; to: string; type: DependencyProposalType; reason: string; evidence: string[] }
export interface DependencyProposal extends DependencyProposalInput {
  id: string; state: 'pending' | 'accepted' | 'rejected'; proposedBy: string; proposedAt: string;
  decidedBy?: string; decidedAt?: string; decisionReason?: string;
}
export interface DependencyStudy {
  conflicts: { tasks: [string, string]; paths: string[] }[];
  unknownTouches: string[];
  redundant: { taskId: string; predecessorId: string; via: string[] }[];
  cycles: { path: string[] }[];
}
export const DEPENDENCY_PROPOSAL_TYPES: readonly DependencyProposalType[];
export function studyDependencies(tasks: Array<Pick<TaskCard, 'id' | 'predecessors' | 'touches'>>): DependencyStudy;
export function openTaskStore(options: TaskStoreOptions): TaskStore;
export function resolveTaskStoreRoot(workspacePath: string, env?: Record<string, string | undefined>, platform?: string, home?: string): string;
export function validateWorkflow(definition: WorkflowDefinition, options?: { resolve?: Partial<Record<'agent' | 'mcp' | 'skill' | 'script', (name: string) => boolean>> }): { valid: boolean; errors: string[] };
export function builtinWorkflow(id: string, version?: string): WorkflowDefinition | undefined;
export function labelText(label: WorkflowLabel | undefined, lang?: string): string;
export function workflowGraph(definition: WorkflowDefinition): { entry: string; terminals: string[]; states: Map<string, WorkflowState>; targets(id: string): string[] };
export function linearStates(definition: WorkflowDefinition): WorkflowState[] | undefined;
export function hostHooks(definition: WorkflowDefinition): Array<{ id: string; version: string; sha256: string; phase: string; stepId?: string; eventTypes?: string[] }>;
export function renderMermaid(definition: WorkflowDefinition, options?: { lang?: string }): string;
export function renderWorkflow(definition: WorkflowDefinition, options?: { lang?: string }): string;
export function readWorkflowMarkdown(text: string): { definition: WorkflowDefinition; front: Record<string, string>; human: string; diagram: string | null; status: 'clean' | 'json' | 'human' | 'conflict' };
export function syncWorkflowMarkdown(text: string, options?: { prefer?: 'json' | 'human' }): { status: 'clean' | 'rendered' | 'patched' | 'conflict'; definition: WorkflowDefinition; patch: WorkflowPatchOp[]; text?: string };
export function parseMermaid(text: string): { nodes: Map<string, 'state' | 'choice' | 'fork' | 'join'>; labels: Map<string, string>; edges: Array<{ from: string; to: string; label: string; line: number }> };
export function diagramPatch(definition: WorkflowDefinition, text: string): WorkflowPatchOp[];
export function applyWorkflowPatch(definition: WorkflowDefinition, ops: WorkflowPatchOp[]): WorkflowDefinition;
export function diffWorkflows(before: WorkflowDefinition, after: WorkflowDefinition): WorkflowChange[];
export type WorkflowSimulation = { valid: boolean; errors: string[]; maxVisits?: number; paths: Array<{ trail: string[]; end: 'success' | 'failure' | 'cancelled' | 'loop-bound' | 'stuck' }>;
  truncated?: boolean; covered: string[]; uncovered: string[]; terminals?: string[]; complete: boolean };
export function simulateWorkflow(definition: WorkflowDefinition, options?: { maxPaths?: number }): WorkflowSimulation;
export type WorkflowValueProposal = { path: string; value?: unknown };
export function proposeWorkflowValues(definition: WorkflowDefinition, proposals: WorkflowValueProposal[]): { valid: boolean; errors: string[]; definition: WorkflowDefinition; changes: WorkflowChange[] };
export function hashWorkflow(definition: WorkflowDefinition): string;

// PIL-33 workflow-chain/1 and PIL-44 sub-task batches.
export const CHAIN_SCHEMA: 'workflow-chain/1';
export const CHAIN_TARGETS: readonly ('backlog' | 'workflow' | 'same-card' | 'return' | 'none')[];
export const CHAIN_MODES: readonly ('auto' | 'confirm' | 'manual')[];
export const CHAIN_LIMITS: Readonly<{ links: number; depth: number; cards: number; maxVisits: number }>;
export type WorkflowChain = { schemaVersion: 'workflow-chain/1'; id: string; version: string; select?: 'all' | 'first' | 'ask';
  maxVisits?: number; maxCards?: number; links: Record<string, any>[] };
export type ChainAction = { linkId: string; key: string; kind: string; mode?: 'auto' | 'confirm' | 'manual'; rootTaskId?: string;
  parentId?: string; depth?: number; rights?: unknown; workflow?: string; backlogId?: string; state?: string; prompt?: string;
  refs?: string[]; tasks?: Record<string, unknown>[]; dropped?: string[]; truncated?: boolean };
export function valueAt(root: unknown, path: string): unknown;
export function validateChain(chain: unknown): { valid: boolean; errors: string[]; warnings: string[] };
export function matchLinks(chain: WorkflowChain, end: Record<string, unknown>): { select: string; links: Record<string, any>[]; ask: boolean };
export function planChainOutputs(chain: WorkflowChain, end: { card: { id: string; attempt?: number; depth?: number; rootTaskId?: string;
  rights?: unknown; cardsInChain?: number }; workflow: string; state?: string; outcome: string; accepted?: boolean; context?: unknown;
  visits?: Record<string, number>; done?: Iterable<string> }): { actions: ChainAction[]; stopped: { linkId?: string; reason: string }[]; ask: boolean };
export function simulateChain(chain: unknown, options?: { start?: string; maxPaths?: number }): { valid: boolean; errors: string[];
  warnings?: string[]; paths: { trail: string[]; end: string }[]; truncated?: boolean; unused?: string[] };
export function touchesOverlap(left: string, right: string): boolean;
export function planTaskStarts(tasks: { id: string; touches?: string[]; dependsOn?: string[] }[], options?: { checkedWrites?: boolean }): { starts: { id: string; after: string[] }[];
  shared: { path: string; subtasks: string[]; owner: string }[]; unknown: string[]; conflicts: { between: string[]; paths: string[] }[]; parallel: boolean };
export type SyncRef = { version: string; sha256: string };
export type SyncItem = SyncRef & { id: string; updatedAt: string | null; updatedBy: string | null };
export type SyncState = "identical" | "modified-here" | "modified-there" | "conflict" | "only-here" | "only-there" | "deleted-here" | "deleted-there" | "unknown";
export type SyncRow = { id: string; state: SyncState; action: string | null; here: SyncItem | null; there: SyncItem | null; base: SyncRef | null; ack: boolean; missing?: string[] };
export type SyncDifferences = { here: number; there: number; conflicts: number; missing: number; unknown: number };
export type SyncPreview = { schemaVersion: "workflow-sync/1"; rows: SyncRow[]; differences: SyncDifferences };
export type SyncStep = { id: string; op: "write" | "delete"; direction: "here" | "there"; expected: string | null; source: string | null; confirmDelete?: boolean };
export const SYNC_SCHEMA: "workflow-sync/1";
export function syncItem(definition: WorkflowDefinition, meta?: { updatedAt?: string; updatedBy?: string }): SyncItem;
export function syncDigest(items: SyncItem[]): { schemaVersion: "workflow-sync/1"; sha256: string; items: SyncItem[] };
export function classifySync(here: SyncRef | null, there: SyncRef | null, base: SyncRef | null, options?: { reachable?: boolean }): SyncState;
export function syncPreview(input: { here: SyncItem[]; there: SyncItem[] | null; bases?: Record<string, SyncRef>; dependencies?: Record<string, string[]> }): SyncPreview;
export function selectSync(preview: SyncPreview, mode?: "manual" | "pull" | "mirror"): SyncRow[];
export function planSyncApply(preview: SyncPreview, selection: { id: string; confirmDelete?: boolean; restore?: boolean }[]): SyncStep[];
export function applySyncWrite(current: { sha256: string } | null, write: { expected: string | null; definition?: WorkflowDefinition; delete?: boolean; confirmDelete?: boolean }):
  { ok: true; write?: boolean; delete?: boolean } | { conflict: true; reason: string };
export function draftFromPublished(published: WorkflowDefinition | null, edited: WorkflowDefinition, by: { author: string; at: string }):
  { definition: WorkflowDefinition; modified: { author: string; at: string; origin: string | null; originVersion: string | null } };
export type WorkflowMovePreview = { schemaVersion: "workflow-move/1"; kind: "move" | "return"; taskId: string;
  from: { workflowId: string | null; version: string | null; stepId: string | null }; to: { workflowId: string; version: string; stepId: string };
  equivalents: { from: string; to: string; reason: string; applied: false }[]; reused: string[]; redo: string[];
  capabilities: { gained: string[]; lost: string[] }; criteria: { added: string[] }; dependents: string[];
  acceptanceDropped: boolean; running: boolean; digest: string };
export function stateOrder(definition: WorkflowDefinition): string[];
export function previewWorkflowMove(input: { card: Partial<TaskCard>; from: WorkflowDefinition | null; to: WorkflowDefinition | null; entry?: string;
  kind?: "move" | "return"; dependents?: string[] }): WorkflowMovePreview;
export type WorkflowMoveInput = { kind?: "move" | "return"; workflowId?: string; workflowVersion?: string; entry?: string; previewDigest?: string; reason?: string };
export interface TaskStore {
  dependentsOf(id: string): string[];
  previewWorkflowMove(id: string, input: Omit<WorkflowMoveInput, "previewDigest" | "reason">): WorkflowMovePreview;
  moveWorkflow(id: string, input: WorkflowMoveInput, options?: { expectedRevision?: number }): TaskCard;
  moveWorkflows(items: { taskId: string; expectedRevision?: number; previewDigest: string }[], input: Omit<WorkflowMoveInput, "previewDigest">): TaskCard[];
}
