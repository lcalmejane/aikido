---
description: Permanently delete a finished, cancelled or archived private task. Do NOT use for running or waiting tasks (stop them first) or editing card files.
hosts: all
---

# /aikido-delete-task

Apply the [aikido-tasks skill](.aikido/hard_points/system/aikido-tasks/SKILL.md).

Preview the card with `aikido task show <id>`, ask the user to confirm its ID, then run `aikido task delete <id> --confirm`. A running or scheduled task must be stopped or cancelled first. Deletion cannot be undone. If the `aikido` CLI and the installed `task.mjs` (Node 24+) are both unavailable, stop and report it; do not edit card files by hand.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
