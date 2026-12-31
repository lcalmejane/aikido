# Private Task Store

The Task Store is a deterministic Node.js library and command distributed with
AI-KIDO. It stores private task cards, plans, workflow snapshots and events. It
is not a server, worker, scheduler, watcher, RAG corpus, or model-managed state
file. AI-KIDO starts no resident process and makes no network requests.

## Private storage and authority

`openTaskStore` requires an existing absolute workspace path and an actor
provided by the caller. By default, data is stored outside the checkout at
`aikido/tasks/<workspace-id>` in the OS user-data directory. The store rejects
paths inside the workspace, symlink components, and writes without its
exclusive lock. The journal is authoritative; projections are reconstructible.
Commands that only read take no lock (`readOnly`). The CLI waits up to 30 seconds for
its turn, then fails with `writer_locked` and the process that holds the store; the
API waits `lockWaitMs` (0 by default). The lock of a dead process is taken over by
one waiter.

Host adapters MUST derive the actor, workspace/session scope, host identity and
capability evidence from their authenticated host connection. The library
validates actor shape and scope but cannot authenticate external credentials or
prove caller-supplied capability claims. Never accept these values from task
JSON or model output. Cards, prompts, attempts and events stay outside Git,
Memory Bank, Kimono, RAG, shared exports and model/tool output.

## Data model

- Cards have immutable `createdAt`, revision-checked mutations, and `updatedAt`
  only for effective changes. Pass the current integer revision to mutations.
- `parentId` and `predecessors` form a validated DAG. Required children and
  holding predecessors must be met before a parent can become `done`.
- Conditional predecessors (PIL-40) replace `dependsOn` on cards. `dependsOn`
  input is refused; that of an older stored card is read as its predecessors:
  `predecessors: { join: 'all' | 'any', items: [{ taskId, until, delay, kind,
  origin, reason }] }`. `until` is `accepted`, `integrated` (an `integrated`
  or `unchanged` outcome recorded by `recordIntegration`), `finished` (done,
  cancelled or failed), `failed` or `cancelled`. Without `until`, the
  condition is `integrated` when the predecessor recorded an integration and
  the successor reads its files (planned `touches` overlap, or are unknown on
  either side), otherwise `accepted`. `delay` (seconds) counts from that
  event. `kind: 'information'` never holds execution. `touches` lists planned
  project-relative paths. `task-plan/1` keeps `dependsOn` as plan keys;
  instantiated cards receive them as predecessors with `origin: 'plan'`.
  `linkPredecessor` adds or replaces one item, `unlinkPredecessor` removes it
  and `linkTasks({ predecessors })` replaces the set, all revision-checked.
  Every link kind is checked for cycles, refused with code `cycle` and
  `details.path`. `predecessorStatus(task)` returns `satisfied`, `blockers`,
  `wakeAt` for a pending delay, and `impossible` items (for example accepted
  after a cancellation) with a reason and choices: `unlink`, `retry` (refused
  or conflicting integration) and `cancel`. `blockingDependencies(task)`
  returns the IDs still blocking it; `dispatchDue` reports them with
  `impossible` and `wakeAt`.
- `projectTaskScope: true` allows a human owner to access their own tasks from
  other sessions of the same project. It requires `actor.scope.projectId`,
  preserves each task's original session, and does not widen service, plan,
  other-owner or other-project access. The default remains session-scoped.
- `access: { role }` carries the project role decided by the authenticated
  host (PIL-D17). `owner` (default) keeps the rules above. `member` reads
  every card and plan of its project across conversations, writes only its
  own cards, and sees other people's cards masked (`masked: true`: empty
  prompt and inputRefs, result reduced to status and summary). `admin` reads
  and writes every card and plan of the project; events keep the real actor.
  Both roles require a human actor with `scope.projectId`; workspace, tenant
  and project isolation never widen. Linking to a readable card (parent,
  dependency, related) is a read and changes only the downstream card.
- Cards carry a short per-project `number` (also for plan instantiation and
  dispatched children) and `originSessionId`; `updateTask` accepts `order`
  and `backlogId` to reorder or move a card between backlogs.
- Results (`ok`, `partial`, `blocked`, `error`) are separate from acceptance.
  Results move a task to review or waiting, never to accepted or done.
  `acceptTask` records an explicit authorized decision; `done` is a further
  explicit transition requiring acceptance and verified criteria. Criteria are
  non-empty text; removing one also removes its recorded verification.
- Review mode is explicit: the card label, else the review default of its
  pinned workflow (`review:human` with an approval step), else `review:automated`.
  `review:human` is accepted only by the
  user. `review:automated` is accepted from a scored agent review (accepted
  verdict, at least 6/10) that covers every `acceptanceCriteria` entry and runs the
  deterministic checks they name; one failed check rejects. Without a scored
  review, local or remote, the card stays in `review`. The host's workflow actor records the acceptance with its evidence, then marks the card
  `done`, without waiting for a person. Full Auto workflows default to
  `review:automated`; their "with approval" variant keeps `review:human`.
  Agents keep card progress (`ready`, `running`, `review`, `waiting`) in step
  with the work without asking; see the Skill's *Local path* section.
- A `review:human` rejection requires explicit reviewer acknowledgement before
  resuming. A `review:automated` rejection starts a new attempt within the
  retry policy (Swarm `max_retries_per_task`, never for non-retryable codes) or
  the workflow's declared bounded loop; once exhausted, the card is `blocked`
  with its reason. Retries are new attempts on the same task.
- Archive is reversible. Purge requires a revision-checked preview and
  confirmation token, then retains only a minimal tombstone.
- Workflow snapshots are immutable `{id, version, sha256, definition}`.
  New tasks pin the library's current `automatic` version when no workflow is
  supplied; an explicit
  workflow/version is preserved and an invalid selection is rejected. Backlog
  tasks start at the workflow's `plan` step. Card state and workflow step remain
  separate; plans pin their selected workflow and instantiate a deterministic DAG.

## Hooks and execution

Workflow hooks are declarative `{id, version, sha256, phase}` references only.
They never contain inline code. A host registers and runs approved hook modules
using its own verified execution mechanism. AI-KIDO records hook invocations,
deduplicates them by cause/reference, checks cycles and budgets, and applies
only host-returned typed commands. It does not import, invoke or schedule hook
modules. `beforeTransition` hooks must be evaluated by the host and their
matching results supplied to the revision-checked transition call; otherwise
the transition is rejected.

`prepareDispatch({taskInput,parentTaskId?,assignment?,idempotencyKey,
expectedParentRevision?})` returns exactly `{task,attempt}` after persisting a
child card and queued attempt. `taskInput` includes a required `title` and
optional `summary`, `prompt`, `inputRefs`, `labels`, `backlogId`, `priority`,
`parentId`, `predecessors`, `touches`, `relatedTo`, `workflowId`, `workflowVersion`,
`workflowSha256`, `planId`, `stepId`, `required`, `acceptanceCriteria`,
`retryPolicy`, dates and `timezone`. The host persists that returned binding
before spawning its own worker, then calls
`markAttemptStarted(taskId,attemptId,{expectedRevision,leaseId?})` immediately
before execution; that returns the updated `{task,attempt}` with a lease.
AI-KIDO defines no provider-neutral serialized dispatch request and does not
call a dispatcher. The authenticated host owns its own execution request,
hook registration, polling and callback delivery. A worker result does not
accept or finish its parent.

The host advances the built-in automatic path once the card is launched: the
user's request or a schedule is the ready approval, with no further
confirmation. Successful/partial execution moves to `verify` while the card
enters `review`; acceptance then follows the review mode before `complete`:
a scored agent review for `review:automated` (default of Full Auto workflows),
explicit human acceptance for `review:human`. `done` stays a separate
transition, made by the host's workflow actor for `review:automated` and by
the user for `review:human`. Custom workflows are never skipped by this
automatic path.

## Host scheduling and callbacks

`scheduleTask(id, {scheduledAt, timezone, notBefore?, dueAt?, policy?},
{expectedRevision})` records local intent only; it does not dispatch, register
a job or wake a closed application. The card's
`scheduleRegistration.status` starts as `intent-recorded`.
`recordScheduleOutcome(id, outcome, {expectedRevision})` records an event with
required `eventId`, `correlationId`, and status `requested`, `acknowledged`,
`unavailable` or `error`. `requested` requires the selected host identity and
host-verified capability evidence `{capability:"task-scheduling",
supported:true,verifiedAt,source}`. `acknowledged` requires a host `jobId` or
`subscriptionId`; `error` requires `{code, message}`. Repeated event IDs are
idempotent; reuse with different content fails. The host owns the actual
schedule API call and its async callbacks.

`dispatchDue()` is a read-only preview. `dispatchDue({dryRun:false})` fails
with `dispatcher_unavailable`: the store runs nothing itself. Locally, the agents of
the current CLI do the work, driven by `task next|start|deliver|finish`.

Host lifecycle callbacks use `recordPoolEvent` with
`schemaVersion: "task-event/1"`, `eventId`, `taskId`, optional `attemptId`,
`origin`, optional `sequence`/`revision`, timestamp, type
(`spawn`, `start`, `result`, `reset`, `close`, or `peer-message`), payload and
optional asserted scope. Events are deduplicated and correlated to the task
and attempt. Host callbacks must bind actor identity through the authenticated
adapter, not event JSON. Acceptance is not a pool event: call
`acceptTask(id,{accepted,reason},{expectedRevision,eventId?})` after host
authorization. A duplicate acceptance event ID for the same action returns
the current card without a new revision; conflicting reuse fails.

Watchers are also host-owned and opt-in. The package defines no watcher
registration API or background loop. A host without verified schedule/event
capabilities records `unavailable`; it must not claim execution or sync.

## API and command

The npm package exports the same engine as `@aikido-method/cli/task-store` (Node.js
24+). The installed system Skill contains `index.mjs`, `index.d.ts`, `cli.mjs`
and `task.mjs`; it can be used without the npm package:

```js
import { openTaskStore } from '@aikido-method/cli/task-store';

const store = openTaskStore({
  workspacePath: realProjectRoot,
  actor: { id: authenticatedActorId, type: 'host', scope: { projectId } },
});
```

Invoke the installed deterministic command as
`node <installed-task-store-directory>/task.mjs task ...`, or use
`aikido task ...` from the npm package. The CLI uses the invoking OS user as a
local actor and is not a product authentication boundary.

```text
aikido task store init|doctor|reconcile
aikido task workflow register --file <workflow.json>
aikido task workflow create --file <workflow.json>
aikido task workflow update <id> --file <new-version.json>
aikido task workflow validate --file <workflow.json>
aikido task workflow list|show <id>
aikido task plan create|list|show|update|instantiate ...
aikido task create|list|show|update|link|transition|accept ...
aikido task next [--backlog <id>]    # cards that can start together, and what the others wait for
aikido task start|brief <id>         # the brief of the card's agent
aikido task verify <id> --criterion <id> --evidence <text>
aikido task deliver <id> --file <{ summary, proofs }> | --summary <text>
aikido task finish <id> --score <0-10> --reason <verdict> | --person-said <words>
aikido task list|plan list [--full]  # minified JSON, compact summaries by default; --full for whole items
aikido task host-command prepare-create --file <private-submission.json> --service-file <authenticated-descriptor.json>
aikido task host-command prepare-schedule --file <private-submission.json> --service-file <authenticated-descriptor.json> --task-file <actual-host-result.json> [--task-id <id>]
aikido task schedule <id> --at <ISO-8601-offset> --timezone <IANA> --revision <n>
aikido task schedule-result <id> --file <host-outcome.json> --revision <n>
aikido task run --due [--confirm-missed]
aikido task pause|resume|cancel|archive|restore <id> --revision <n>
aikido task purge-preview [--before <timestamp>]
aikido task purge --confirm-token <token>
```

Input JSON may contain private content; keep it outside the checkout.
Workflow validation does not open or create a private store. Updates register
an immutable version; they never rewrite snapshots pinned by existing plans.
Mutations require current revisions and acceptance requires an explicit
boolean. Purge requires a token from a prior preview.

`host-command prepare-create|prepare-schedule` reads private JSON files and
emits a `task-host-command/1` envelope with `executed: false`. It is offline
preparation only: it includes no credentials, does not authenticate a caller,
invoke an API, persist a remote acknowledgement, dispatch work or start a
scheduler. A real host adapter must discover the live authenticated
`task-service/1` descriptor, bind its project/session scope and invoke the
envelope. Preparation requires the descriptor to advertise enabled Core
Agent scheduling; Copilot Cloud, AI Hubs and unadvertised targets are
unavailable. The selected Core target is recorded as envelope metadata only;
Core commands do not receive `targetId`, and Core selects the authorized route
from session settings. The submission file uses `schemaVersion: "task-submission/1"`
with a stable `submissionId`, private `prompt`, optional `title`, installed
`agent`, `mode: "act"` and an optional workflow pair (`workflowId`,
`workflowVersion`). By default the create envelope pins `automatic@2.0.0`;
custom workflow IDs must be paired with an explicit version. Core
`task-service/1` create accepts these two fields and validates that the pinned
workflow exists. The schedule command does not accept workflow fields. For
scheduling, include future `scheduledAt` with an explicit offset plus a
matching IANA `timezone`. `scheduleAttempt` defaults to 1.

The current Core service has no workflow-discovery route. Use an exact custom
workflow ID/version only when available from authenticated host context or
provided by the user; Core validates it on create. If validation rejects it,
do not silently substitute another workflow. Changing workflow after an
uncertain create outcome requires resolving the original command before
starting a new submission.

The create envelope's command ID is stable for the submission ID, so a lost
create acknowledgement can be retried without creating a second card. Schedule
preparation requires an actual matching create acknowledgement, or after a
definite rejection an authenticated `task-snapshot/1` plus `--task-id`. The
schedule envelope uses the card's current revision. Replay the exact envelope
after an unknown outcome; only after a definite rejection refresh the same
card and increment `scheduleAttempt` to create a new command ID. Report success
only from an actual host acknowledgement matching the command ID and containing
the job ID and acknowledgement ID. Never synthesize an acknowledgement from
the prepared envelope.

## Deterministic testing

Tests and embedding hosts can inject `clock` and `idGenerator` through
`openTaskStore` to verify timestamps, IDs, idempotency, interruption recovery,
schedule callbacks and retry behavior without relying on wall-clock time or
random values.

## Optional modules and workflow library

AI-KIDO, Tatami Agent, Tatami Core Agent and Tatami Core are independent. `task.mjs`
detects what is present on every run and adapts:

| Situation | Workflows | Cards |
|---|---|---|
| Knowledge base only | Files in the library, registered in the private store | Private store |
| Core Agent reachable | Created, changed and deleted by the Core Agent (MCP) | Core Agent Task Service |
| Core Agent configured but stopped, older or untrusted | Refused (`host_unavailable`); `--local` works on the knowledge base explicitly | Refused; `--local` uses the private store |
| No knowledge base (Core Agent alone) | `.tatami/workflows/` | Core Agent Task Service |

Detection reads the `tatami-core-agent` entry of `.mcp.json` and its runtime file, or
`AIKIDO_CORE_AGENT_URL`, `AIKIDO_CORE_AGENT_TOKEN` and `AIKIDO_CORE_AGENT_PROJECT`,
or the connection saved by `task config core-agent set`. The address is stored in the
Git-ignored `.aikido/spec/aikido/core-agent.json`, the token in `~/.aikido/core-agent/`.
A runtime file is trusted only when it is private, outside the workspace and points
to this machine. `--local` forces local operation. When a Core Agent is configured but
unusable, commands are refused with `host_unavailable` instead of silently working
locally; every answer names its `route` (`core-agent` or `local`).

Library, by priority: `.aikido/hard_points/workflows/` (read-only method templates),
then `.aikido/gen/workflows/` (project templates). Each version is one immutable file,
`<id>/<version>.workflow.md` (`workflow/2`). Cards stay outside Git, in the private store or the Core Agent.

```text
node task.mjs host status
node task.mjs workflow list|show <id>
node task.mjs workflow save --file <draft.json>
node task.mjs workflow delete <id> --confirm
node task.mjs workflow sync
node task.mjs task launch|stop|done|events|delete|sync ...
node task.mjs task plan send --file <plan.json> [--confirm]
node task.mjs task link|unlink <id> --after <task id> [--until <state>] [--join all|any]
node task.mjs task preflight --file <needs.json> [--full]
node task.mjs task series list|save --file <series.json>|pause|resume|skip|run|delete <id>
node task.mjs task result show|pull <id> [--digest <digest>] | pull --file <bundle.json>
node task.mjs task bulk <action> --ids <id,id> | --state <s[,s]> [--workflow <id>] [--backlog <id>] [--archived true|false] [--text <words>] [--value <n>] [--confirm <digest>]
node task.mjs task config core-agent show|set|clear
```

A card is piloted where it lives: on the Core Agent when it exists there, locally
otherwise. The full command list is in the `aikido-tasks` skill.

Remote Core Agent: `task launch` sends this workstation's differing files for that task
only (`task-seed/1`, its own space, never the server's shared copy; `--no-seed` to skip),
in `task-seed-part/1` parts of at most 512 KiB whatever the project size;
`task result pull` previews a task's files (`task-result-bundle/1`) and writes them here
with `--digest`, all or nothing: a file changed here since the task started is a
conflict. No commit, push or fetch.

Bulk actions (`task bulk`, `task-bulk/1`, Core Agent only) apply one action to several cards chosen by id
or by filter: the first call is a preview (command or refusal reason per card, digest), and only `--confirm <digest>`
runs it; a selection changed since the preview is refused, and running the same confirmation again does nothing.
A card not yet finished is cancelled before `delete`.

Repeating tasks (`task series`, `task-series/1`) exist only on the Core Agent, whose
scheduler fires them; without it the command fails rather than repeating locally.
A missed occurrence (computer off) proposes one run at most (`missed: ask`), a series
ends at its count, date or token budget, stops after `stopAfterFailures` failures in a
row, and never retriggers itself. Clock changes: a missing time moves past the jump, a
doubled time runs once.

A draft is `{ "id?": "...", "label": "...", "description?": "...", "steps": [{ "label": "...", "type": "plan|dispatch|wait|verify|approve" }] }`
with exactly one `dispatch` step; the final step and the version are generated.
`workflow sync` registers library templates in the private store and publishes private
linear workflows missing from the library, through the Core Agent when it is present.

## Workflow chains and task starts

- `chain.mjs` (`workflow-chain/1`): ordered rules linking workflows outside their immutable versions. `validateChain`,
  `simulateChain`, `planChainOutputs` (pure: the host applies the returned actions). Outputs: `backlog` (cards, nothing
  launched), `workflow` (linked card, launched only in `auto`), `same-card`, `return`, `none`. A success leaves only once
  accepted; idempotency key card + attempt + outcome + link; loops bounded by `maxVisits`, depth 8, card budget per
  chain. Target, workflow and rights come from the link and the upstream card; agent outputs only fill allowed task fields.
- `parallel-plan.mjs`: `planTaskStarts` gives, from touches and `dependsOn`, the tasks each one waits for (`after`) and the
  single-owner shared zones; a task starts as soon as those are finished. Tasks without estimate run alone. With
  `checkedWrites`, files in common hold nothing back. Orchestrator recommendation only, never injected into agent prompts.
- `subtaskIntegration` on a parent card: `end` (default when absent) keeps its sub-tasks' results until the parent is
  accepted, then integrates them in creation order before the parent; `continuous` integrates each accepted sub-task at
  once. The nearest ancestor that sets it decides; the host applies it (the Store only validates and keeps it).

## Workflow synchronisation

- `sync.mjs` (`workflow-sync/1`): three-way state per element (common base, here, there) with `classifySync`; first
  contact with different contents is a conflict, never newest wins. `syncItem`, `syncDigest` (global fingerprint),
  `syncPreview` (rows and `{ here, there, conflicts, missing, unknown }`), `selectSync` (manual, pull, mirror; never a
  conflict or a deletion), `planSyncApply` (deletion needs `confirmDelete` or `restore`), `applySyncWrite` (expected
  fingerprint at the destination; a replay writes nothing) and `draftFromPublished` (draft `version + patch`, marked
  modified, published version untouched). The host moves the common base only on `ack`.

## Moving a card between workflows

- `move.mjs` (`workflow-move/1`, PIL-34): `previewWorkflowMove` lists proposed equivalent states (never applied on
  their own), reused outputs, work redone, capabilities gained or lost, added criteria and downstream cards, with a
  digest. `TaskStore.previewWorkflowMove`, `moveWorkflow` (same card, new pinned workflow, or `kind: 'return'` to an
  earlier state) and `moveWorkflows` (batch, same state) require that digest. History (`workflowHistory`), results and
  attempts are kept; acceptance is never carried, so dependents keep their link and wait for the new end. A running card
  is refused: interrupt it, or move it at the next state. A linked follow-up is a new card with `originTaskId`.
