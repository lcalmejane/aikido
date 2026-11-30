---
description: Move waiting local cards to the Core Agent. Do NOT use for launching work or syncing running cards.
hosts: all
---

# /aikido-sync-tasks

Apply the [aikido-tasks skill](.aikido/hard_points/system/aikido-tasks/SKILL.md).

Run `aikido task host status` and preview the waiting cards with `aikido task list --state waiting`, then ask the user to confirm and run `aikido task sync --confirm`. Waiting local cards are created on the Core Agent and cancelled locally. Running the command twice creates no duplicate. If the `aikido` CLI and the installed `task.mjs` (Node 24+) are both unavailable, stop and report it; do not edit card files by hand.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
