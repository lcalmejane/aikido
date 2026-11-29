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
