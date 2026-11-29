---
description: Create a workflow/2 draft, check it and save it as a new workflow. Do NOT use for changing an existing workflow; use /workflow-edit.
hosts: all
---

# /workflow-new

Apply the [aikido-workflow skill](../system/aikido-workflow/SKILL.md).

1. Ask for the goal, the steps, who works on each (agent or human) and how it ends.
2. Write the JSON block (`publication: draft`, version `1.0.0`), then `render` it.
3. Run `validate` and `test`; fix until `complete: true`.
4. Preview the diagram, ask the user to confirm, then save with `aikido task workflow save` (or `workflow_save`).
5. If the `aikido` CLI and the Core Agent workflow tools are both unavailable, stop and report it.
