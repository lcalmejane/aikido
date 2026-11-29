---
description: List or inspect immutable AI-KIDO workflow snapshots. Do NOT use for editing or publishing a workflow; use /workflow-edit or /workflow-publish.
hosts: all
---

# /aikido-show-workflow

Apply the [aikido-workflow skill](../system/aikido-workflow/SKILL.md). Read-only: nothing to preview or confirm.

Use `aikido task workflow list` or `aikido task workflow show <id>`. Report the
workflow version and hash. Do not edit snapshots or claim that a scheduler,
dispatcher or host capability exists unless it has been verified. If the `aikido` CLI and the Core Agent workflow tools are both unavailable, stop and report it.
