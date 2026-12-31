---
description: Create and instantiate a private task plan against a versioned workflow. Do NOT use for launching, scheduling or importing an existing analysis or search plan.
hosts: all
---

# /aikido-plan-task

Apply the [aikido-tasks skill](.aikido/hard_points/system/aikido-tasks/SKILL.md).

1. Save the plan as a private JSON input file, outside Git and the
   Memory Bank. Keep prompt text and references scoped to the authorized user
   and workspace.
2. Create it with `aikido task plan create --file <private-json>`, or invoke
   the installed Task Store Skill's `task.mjs` with Node 24 when the npm CLI is
   unavailable. Without a `workflowId` it uses `automatic`; give each task its `touches`.
3. The engine validates task links as a DAG. If the user only asked for a plan, show it
   and stop. If they asked for the work, run `aikido task plan instantiate <plan-id>`
   and follow the [local path](.aikido/hard_points/system/task-store/SKILL.md#local-path-the-store-organises-the-agents-of-this-cli-work).
4. With a Core Agent, send the approved plan to its backlog instead: `aikido task plan send --file <private-json>`
   (preview), then the same command with `--confirm`. Sending the same plan again returns `duplicate: true`.
5. If the `aikido` CLI and the installed `task.mjs` (Node 24+) are both unavailable, stop and report it; do not edit card files by hand.

## Execution contract

1. On a Core Agent, preview every write and apply it only after the user's confirmation.
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
