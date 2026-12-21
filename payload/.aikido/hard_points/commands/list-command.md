---
description: List AI-KIDO commands and descriptions from the project's command catalog. Do NOT use to create, modify or execute commands.
hosts: all
---

# /list-command

## Fiche

Read `commands_list.md` at the project root and display its commands and
descriptions. Do not invent entries or claim availability on a host when the
catalog does not establish it.

**Read-only**: reports only and edits nothing, so no preview or confirmation step applies. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Procedure

1. Read the commands section of `commands_list.md`. If the file is absent or
   inaccessible, report the actual problem and stop.
2. Display every listed command with its description and cite the catalog.
   If the section is empty or cannot be parsed, report that rather than
   returning an illustrative list.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../system/orchestrator/contract.schema.json)).
