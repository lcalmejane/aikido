---
description: Report the automated share of a workflow/2: states, hooks and card. Do NOT use for cost estimates or behavioural tests; use /workflow-test.
hosts: all
---

# /workflow-score

Apply the [aikido-workflow skill](.aikido/hard_points/system/aikido-workflow/SKILL.md). Read-only: nothing to preview or confirm.

Call `workflow_score` on the Core Agent (or `capability_automation` with kind
`workflow`). Report the score, the method and each step with its class and reason.
Give no cost estimate. If these Core Agent tools are unavailable, stop and report it.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
