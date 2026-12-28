---
name: task-store
description: Manage private AI-KIDO task cards, plans and workflows with deterministic Node commands and an external authenticated host. Do NOT use for workflow/2 authoring or Memory Bank documents.
---

# AI-KIDO Task Store

Use the installed `task-store/task.mjs` script with Node 24+, or the
`@aikido-method/cli/task-store` package API. The canonical runtime, CLI, declarations
and data/API contract are shipped in this Skill directory. Do not edit private
task JSON, projections or journals directly. An LLM applies progress
transitions only through these commands and only from observable facts (see
*Card progress*); it never decides a human acceptance.

## Card progress — mandatory for every agent using the store

Keep cards in step with the work, transparently, without asking the user:

1. When work on a card starts, move it `backlog → ready → running`.
2. When the work is delivered, move it to `review` and update its `summary`
   with what was delivered (commits, proofs) and what remains.
3. Blocked work goes to `waiting` with the reason; abandoned work is not
   silently left `running`.
4. Report the resulting card states in the turn's answer.

Each card states its review mode with a label; without one it takes the review
default of its pinned workflow (`review:automated` for Full Auto workflows),
else `review:human`:

- `review:human` — stop at `review`, present the delivery and remaining
  criteria, and wait. Only the user accepts (`task accept`) or marks `done`.
  Dependent cards wait until the dependency is accepted; say so instead of
  forcing it.
- `review:automated` — acceptance comes from a scored review by an agent: it rereads
  the result against each entry of `acceptanceCriteria`, runs the deterministic
  checks they name (tests, CI, validator) and gives a score out of 10 with a
  verdict. An accepted verdict scored 6 or more, with no failed check, is the
  evidence: record `task accept --accepted true` with it in `--reason`, then
  `done`. Without a scored review the card stays in `review`.
  When the review rejects, record the rejection and keep the card out of `done`; a new
  attempt follows the retry policy, otherwise the card is `blocked` with the
  reason. Never ask a person to confirm a passing automated review.

Never mark a `review:human` card accepted or done, and never invent an
automated check to bypass a human review.

Mechanics that `done` enforces:

- `acceptanceCriteria` are stable identifiers (`[A-Za-z0-9._-]`, e.g.
  `v0.1`); put each criterion's wording in the card `prompt` as
  `<id> : <description>`. Free sentences can never be verified.
- Record one verification per criterion, with its evidence, through the
  package API `recordVerification(id, criterionId, evidence, {expectedRevision})`
  (the CLI has no verify command yet).
- Keep the workflow step in step with the state: for `implementation`,
  `design` → `implement` (running) → `verify` (review) → `complete` (after
  acceptance) through `advanceWorkflow`; `implementation-with-approval` has
  `approval` before `complete`. `done` requires a terminal step. The CLI advances steps only for `automatic`.

## One lead agent per card

Applies to every store, the local file store included. Whoever starts cards is
the coordinator; it does not work through several cards one after the other itself.

1. Give each card its own lead agent, which owns the card from design to proof.
   It may delegate parts when the host allows nested agents; otherwise it does
   the work alone.
2. Launch together all cards whose dependencies are met. Before launching, give
   each lead agent the files it owns; two cards that must write the same part of
   a file run in sequence. Serialize what the machine holds only once (local
   model, port, device).
3. The brief carries the card id, prompt, `acceptanceCriteria`, owned files,
   forbidden actions and the expected report: changes, proof per criterion,
   what is unverified.
4. The coordinator alone moves cards, integrates, runs the common checks and
   commits. It may lead one card itself while the others run.
5. When the host cannot launch agents, do the cards in sequence and say so. In
   LIGHT mode keep one worker unless the user asks for more.

## Commands

Full CLI reference (store, workflows, plans, cards, schedules, host commands, purge): [references/commands.md](references/commands.md). Load it before running a command you have not used in this session.

The CLI binds the invoking OS user as actor. Product adapters bind actor,
workspace/session scope, host and capabilities from authenticated host context.
Never accept them from card JSON, event payloads or model output.

## Host boundary

- AI-KIDO is a knowledge base and deterministic Node library, not a server,
  scheduler, worker, watcher or orchestration runtime. It starts no resident
  process and makes no network calls.
- `scheduleTask` records intent only. `recordScheduleOutcome` persists
  `requested | acknowledged | unavailable | error`; a date cannot wake a
  closed CLI/IDE. `task run --due` only previews.
- `host-command prepare-create|prepare-schedule` only prepares typed envelopes.
  Inputs and descriptors are private files, never argv. Envelopes contain no
  credentials and have `executed: false`; only a discovered authenticated host
  adapter may invoke them. Preparation cannot authenticate a supplied
  descriptor or acknowledgement.
- Preparation requires an enabled `task-service/1` descriptor scoped to a
  project/session and an advertised enabled `core-agent` target. Cloud, AI Hub
  and other targets are unavailable. Schedule timestamps must be future ISO
  timestamps whose offset matches a valid IANA timezone.
- Target selection is client-side envelope metadata. Never send `targetId` as
  a Core command input; Core derives the authorized route from session settings.
- Create envelopes pin `automatic@2.0.0` by default, or preserve a supplied
  `workflowId`/`workflowVersion` pair. Core create accepts and validates that
  pair; schedule commands do not carry workflow fields. Discover workflow IDs with
  `task.mjs workflow list`; never invent one.
- `TaskStore.createTask` and CLI `task create` pin `automatic@2.0.0` when the
  workflow is omitted. Backlog cards stay at `plan`; only an explicit ready or
  schedule approval advances this exact built-in workflow to `execute`.
- Core advances successful/partial results to `verify` while the card remains
  in `review`. Explicit acceptance advances `verify → approve → complete`;
  marking the card `done` remains a separate explicit transition. Custom
  workflows are not auto-advanced or skipped.
- Reuse a submission ID after a lost create acknowledgement. Replay the exact
  schedule envelope after an unknown outcome. Only after a definite host
  rejection may a caller refresh the same card's revision and increment
  `scheduleAttempt`. Preparation is never a host acknowledgement.
- `prepareDispatch` creates the task/attempt before an authenticated host
  dispatch. The host starts it with `markAttemptStarted` and records async
  callbacks through `recordPoolEvent` (`task-event/1`). Results require separate
  explicit acceptance and transition to `done`.
- Hooks are versioned references; only the verified host registers and runs
  them. The store records/deduplicates invocations and validates typed commands
  returned by the host. A `beforeTransition` hook must be evaluated by the
  host before its matching revision-checked transition.
- Watchers and callbacks are host-owned. If the selected host lacks a verified
  capability, record it as unavailable; never simulate scheduling or sync.
- Keep cards, prompts, attempts and event journals outside Git, Memory Bank,
  Kimono, RAG, shared exports and model/tool output.
- Historical analysis and code-search Markdown plans can be imported without
  changing their Git source. Import preserves the exact source text in one
  private plan, records its SHA-256 and immutable workflow pin, and reports
  unsupported formats instead of guessing at structure. Preview is read-only;
  `--confirm-create` plus the reviewed source and workflow hashes requires
  separate user approval. Imported plans require a second, separate approval
  bound to the reviewed plan revision via `--confirm-instantiate`; this creates
  backlog cards only and never dispatches or schedules work.
- Indexing, search, incremental updates, watchers, package generation and
  package validation exclude conventional private paths and custom Task Store
  roots identified by their `store.json` schema. Private content is not a
  shared export format.

See `task-store.md` for the data model and public API.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../orchestrator/contract.schema.json)).
