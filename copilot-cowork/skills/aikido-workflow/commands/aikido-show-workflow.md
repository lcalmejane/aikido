---
description: List or inspect immutable AI-KIDO workflow snapshots. Do NOT use for editing or publishing a workflow; use /workflow-edit or /workflow-publish.
hosts: all
---

# /aikido-show-workflow

Apply the [aikido-workflow skill](.aikido/hard_points/system/aikido-workflow/SKILL.md). Read-only: nothing to preview or confirm.

Use `aikido task workflow list` or `aikido task workflow show <id>`. Report the
workflow version and hash. Do not edit snapshots or claim that a scheduler,
dispatcher or host capability exists unless it has been verified. If the `aikido` CLI and the Core Agent workflow tools are both unavailable, stop and report it.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
