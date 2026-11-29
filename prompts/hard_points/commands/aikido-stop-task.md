---
description: Stop a running private task, on the Core Agent when it runs there. Do NOT use for deleting a task or undoing work already done.
hosts: all
---

# /aikido-stop-task

Apply the [aikido-tasks skill](../system/aikido-tasks/SKILL.md).

Preview the card with `aikido task show <id>`, ask the user to confirm, then run `aikido task stop <id>`. The card is routed to where it lives: a Core Agent card is paused and its active job is cancelled; a local card is paused. Work already done is not undone. Resume later with `aikido task resume <id>`. If the `aikido` CLI and the installed `task.mjs` (Node 24+) are both unavailable, stop and report it; do not edit card files by hand.
