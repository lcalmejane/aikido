---
description: Simulate a workflow/2 with stub agents and report coverage, branches and loop bounds. Do NOT use for publishing or scoring the automated share.
hosts: all
---

# /workflow-test

Apply the [aikido-workflow skill](../system/aikido-workflow/SKILL.md). Read-only: nothing to preview or confirm.

Run `aikido task workflow test --file <f>` (or `workflow_test`). Report each path and
its end, uncovered states, stuck paths and the loop bound used. A workflow whose
report is not `complete` is not saved as `testing` or published. To run it for real,
launch a card with this workflow on a local or CLI Core Agent. If the `aikido` CLI and the Core Agent workflow tools are both unavailable, stop and report it.
