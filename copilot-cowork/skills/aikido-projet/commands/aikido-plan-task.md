---
description: Create and instantiate a private task plan against a versioned workflow. Do NOT use for launching, scheduling or importing an existing analysis or search plan.
hosts: all
---

# /aikido-plan-task

Apply the [aikido-tasks skill](.aikido/hard_points/system/aikido-tasks/SKILL.md).

1. Save the user-approved plan as a private JSON input file, outside Git and the
   Memory Bank. Keep prompt text and references scoped to the authorized user
   and workspace.
2. Create it with `aikido task plan create --file <private-json>`, or invoke
   the installed Task Store Skill's `task.mjs` with Node 24 when the npm CLI is
   unavailable. Select `automatic`, `analysis` or `implementation` as appropriate.
3. Show a preview of the plan and its pinned workflow ID/version/hash before instantiation.
4. After the user gives confirmation, run `aikido task plan instantiate <plan-id>`. The engine
   validates task links as a DAG and returns stable task IDs.
   With a Core Agent, send the approved plan to its backlog instead: `aikido task plan send --file <private-json>`
   (preview), then the same command with `--confirm`. Sending the same plan again returns `duplicate: true`.
5. Never start a worker from plan creation alone. Dispatch requires the
   selected authenticated host; AI-KIDO provides no dispatcher or scheduler.
6. If the `aikido` CLI and the installed `task.mjs` (Node 24+) are both unavailable, stop and report it; do not edit card files by hand.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
