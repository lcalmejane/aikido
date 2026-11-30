---
description: Change a workflow/2 from a request, a diagram edit or a JSON edit, through a validated diff. Do NOT use for creating a new workflow or publishing it.
hosts: all
---

# /workflow-edit

Apply the [aikido-workflow skill](.aikido/hard_points/system/aikido-workflow/SKILL.md).

1. Read the current `.workflow.md`. Diagram edited → `sync`; JSON edited → `render`.
2. A request in words becomes value proposals checked by `propose` (`workflow_understand`).
3. Preview the diff (`diff --against` the saved version) and apply only after the user gives confirmation.
4. Run `test`, then save the next version; a published version is never edited in place.
5. If the `aikido` CLI and the Core Agent workflow tools are both unavailable, stop and report it.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
