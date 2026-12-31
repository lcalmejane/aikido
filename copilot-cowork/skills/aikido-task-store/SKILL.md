---
name: aikido-task-store
description: "Manage private AI-KIDO task cards, plans and workflows with deterministic Node commands and an external authenticated host. Do NOT use for workflow/2 authoring or Memory Bank documents."
license: MIT (c) 2025-2026 DEDALE-SOFTWARE SAS, see LICENSE.txt
metadata:
  category: productivity
  icon: Database
  plugin: aikido
  source: "AI-KIDO 1.6.5 system skill task-store; commands aikido-import-plan"
---

> **Packed Skill.** This host limits the files of a Skill, so the files referenced below are packed in `runtime.mjs`. First run `node <this-skill-folder>/runtime.mjs extract <work-dir>` (a writable folder outside this Skill), then resolve every relative path from `<work-dir>`.

# AI-KIDO Task Store

Use the installed `task-store/task.mjs` script with Node 24+, or the
`@aikido-method/cli/task-store` package API. The canonical runtime, CLI, declarations
and data/API contract are shipped in this Skill directory. Do not edit private
task JSON, projections or journals directly. An LLM applies progress
transitions only through these commands and only from observable facts; it never
decides a human acceptance.

## Local path: the store organises, the agents of this CLI work

With the file store, no execution host is needed and nothing waits for a person,
unless a card says `review:human`. When a Core Agent also runs on the machine, add
`--local` to every `task` and `workflow` command: without it, `task create` creates
the card on the Core Agent. The coordinator loops until `next` is empty:

1. `task plan create --file` then `instantiate`, or `task create --file`: each
   card has a `prompt`, `acceptanceCriteria` and the `touches` it may write. No
   workflow named: `automatic`. A new one is saved with `workflow save`, which
   validates it, and is usable at once.
2. `task next`: `together` can start now, `after` waits for the files of the cards
   in its `waitsFor`, `unknown` has no `touches` (add them or run it alone), `rejected` starts again.
3. `task start <id>` for each card of `together`: its `brief` is what the lead
   agent needs. Launch the lead agents together.
4. `task deliver <id> --file <{ summary, proofs: { <criterion>: <evidence> } }>`
   with the agent's report. The card goes to review once every criterion has its proof.
5. Score the result out of 10 against the criteria, then
   `task finish <id> --score <n> --reason <verdict>`. From 6 the card is `done`
   and `launchable` lists what follows; below, start it again: the next brief
   carries the reason.

Do steps 4, 5 and 3 as soon as **one** agent reports, without waiting for the
others: a card starts when what it waits for is finished, not when a group is.

The user's request to do the work covers these steps: do not ask again for each
card. Blocked work: `task transition <id> --to waiting --reason <why>`. End the
turn with the state of the cards.

**Agents on the same files.** When `aikido_root` lists `checked-writes` and they
share a Kimono work session (`aikido_snapshot begin` with `session` and the
`workRoot` of a worktree, its id in every brief), add `--checked-writes` to
`task next` and `task finish`: files no longer hold a card back, only dependencies
do. It holds only if every agent writes with `operation: write` and sends as `base`
the `sha256` its read returned (`null` for a new file); after a refused write, read
the file again before writing.
Without that session, or for work that writes through a shell, leave it out: files
in common wait again. Kimono absent: report it `OFF` with its reason.

Review mode of a card: `review:human` when labelled so or when its workflow has an
approval step; else `review:automated`.

- `review:automated`: the score comes from a review that rereads the result and
  runs the checks named by the criteria, never from the worker's own claim. A
  failed check scores below 6. Attempts are bounded by the retry policy.
- `review:human`: stop at `review`, present the delivery, go on with the cards
  that do not depend on it. Only the user accepts: `task finish <id>
  --person-said "<their words>"`. Never remove the label, never invent the words.

Criteria are stable identifiers (`[A-Za-z0-9._-]`, e.g. `v0.1`), worded in the
`prompt` as `<id> : <description>`.

## One lead agent per card

Applies to every store. Whoever starts cards is the coordinator; it does not work
through several cards one after the other itself.

1. Launch one lead agent per card with the agent tool of the current CLI
   ([which type](.aikido/hard_points/concepts/task-preparation.md#context-is-bought-once)). It owns
   the card from design to proof and delegates parts only when the host allows
   nested agents.
2. Launch in one go all cards of `together`, then each following card as soon as it
   is free. Serialize what the machine holds only once (local model, port, device).
3. Send the `brief`, the forbidden actions and the expected report (changes, proof
   per criterion, what is unverified). What else to send, and how to keep it
   cacheable: [task preparation](.aikido/hard_points/concepts/task-preparation.md).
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

For scheduled or remote execution only; the local path above needs none of it.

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

1. Cards and plans the user asked for are written without another confirmation. Preview and confirm deletion, purge, import and anything sent to a host.
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](references/contract.schema.json)).

## AI-KIDO commands served by this Skill

The user asks in plain words; no slash command is typed.

| Command | Purpose |
|---|---|
| [aikido-import-plan](commands/aikido-import-plan.md) | Import an existing AI-KIDO analysis or code-search plan into the private Task Store without changing its source. Do NOT use for free-form notes or creating a new plan from scratch. |
