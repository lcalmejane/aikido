---
description: Create a workflow/2 draft, check it and save it as a new workflow. Do NOT use for changing an existing workflow; use /workflow-edit.
hosts: all
---

# /workflow-new

Apply the [aikido-workflow skill](.aikido/hard_points/system/aikido-workflow/SKILL.md).

1. Ask for the goal, the steps, who works on each (agent or human) and how it ends.
2. Write the JSON block (`publication: draft`, version `1.0.0`), then `render` it.
3. Run `validate` and `test`; fix until `complete: true`.
4. Preview the diagram, ask the user to confirm, then save with `aikido task workflow save` (or `workflow_save`).
   A workflow made during local work is saved once `validate` and `test` pass, without confirmation.
5. If the `aikido` CLI and the Core Agent workflow tools are both unavailable, stop and report it.

## Execution contract

1. Outside local work, preview every write and apply it only after the user's confirmation.
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
