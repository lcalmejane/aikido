---
description: Report outdated or nonexistent dependency versions in any project. Do NOT use for editing manifests or installing updates; the check only reports.
hosts: all
---

# /aikido-deps-check

## Fiche

Follow the [aikido-deps skill](.aikido/hard_points/system/aikido-deps/SKILL.md). Run
`aikido deps check --format text`, then report `missing` versions first, followed by
major, minor and patch upgrades per project. Do not change any file unless the user asks.

**Read-only**: reports only and edits nothing, so no preview or confirmation step applies. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
