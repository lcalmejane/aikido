---
name: show-plan
description: List or inspect private AI-KIDO task plans and their pinned workflows. Do NOT use to create a plan or list task cards.
hosts: all
---

# /show-plan

## Fiche

Use `aikido task plan list` or `aikido task plan show <id>`. Summarize the plan
without exposing private prompt or artifact content to an unauthorized caller.
Plans pin an immutable workflow version; do not imply that changing a template
updates an existing plan.

**Read-only**: lists or shows plans, never edits them, so no preview or confirmation step applies. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../system/orchestrator/contract.schema.json)).
