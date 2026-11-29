---
description: Report the automated share of a workflow/2: states, hooks and card. Do NOT use for cost estimates or behavioural tests; use /workflow-test.
hosts: all
---

# /workflow-score

Apply the [aikido-workflow skill](../system/aikido-workflow/SKILL.md). Read-only: nothing to preview or confirm.

Call `workflow_score` on the Core Agent (or `capability_automation` with kind
`workflow`). Report the score, the method and each step with its class and reason.
Give no cost estimate. If these Core Agent tools are unavailable, stop and report it.
