---
description: List or inspect private task cards without mutating their state. Do NOT use for changing a card state; use the task commands that mutate.
hosts: all
---

# /aikido-show-tasks

Apply the [aikido-tasks skill](.aikido/hard_points/system/aikido-tasks/SKILL.md). Read-only: nothing to preview or confirm.

Use `aikido task list [--state <state>]` for compact summaries, or
`aikido task show <id>` for one whole card (`task list --full` returns every
whole card); when the npm CLI is unavailable, invoke the installed
Task Store Skill's `task.mjs` with Node 24. Reads do not change revision or
timestamps. Limit output to the authenticated caller's workspace and scope;
do not include private prompt text in a shared response.

These commands inspect the local private Task Store. To inspect remote Core
cards, require a currently exposed authenticated host read/snapshot adapter;
do not use Kimono MCP or infer a tool name. If the `aikido` CLI and the installed `task.mjs` (Node 24+) are both unavailable, stop and report it; do not edit card files by hand.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
