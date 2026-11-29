---
description: Report outdated or nonexistent dependency versions in any project. Do NOT use for editing manifests or installing updates; the check only reports.
hosts: all
---

# /aikido-deps-check

## Fiche

Follow the [aikido-deps skill](../system/aikido-deps/SKILL.md). Run
`aikido deps check --format text`, then report `missing` versions first, followed by
major, minor and patch upgrades per project. Do not change any file unless the user asks.

**Read-only**: reports only and edits nothing, so no preview or confirmation step applies. If a required tool, CLI, rule file or source is unavailable, stop and report it.
