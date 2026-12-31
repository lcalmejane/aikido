---
name: aikido-workflow
description: "Use when writing, editing, testing, scoring or publishing an AI-KIDO workflow/2 definition (.workflow.md), from a command, the editor or the file itself. Do NOT use for task cards themselves; use aikido-tasks."
license: MIT (c) 2025-2026 DEDALE-SOFTWARE SAS, see LICENSE.txt
metadata:
  category: automation
  icon: Flow
  plugin: aikido
  source: "AI-KIDO 1.6.5 system skill aikido-workflow; commands aikido-show-workflow, aikido-create-workflow, workflow-new, workflow-edit, workflow-test, workflow-score, workflow-publish"
---

# AI-KIDO Workflows (`workflow/2`)

A workflow is one `.workflow.md` file: front matter, a human part (Mermaid
`stateDiagram-v2` and a "States" section) generated from the JSON block, and the
JSON block, which is the source of truth. Never edit a published version: a
change creates the next version (patch by default, minor when inputs or outputs change).

## Format

- `schemaVersion: "workflow/2"`, stable `id`, semantic `version`, `entry`, `states`.
- State types: `task` (agent, prompt, `mcp`, `tools`, `skills`, `hooks.pre|post`, `next`),
  `choice` (`branches[].when`, `decide`, `otherwise`), `parallel` (`branches`, `join`, `next`),
  `wait`, `approval`, `terminal` (`outcome`).
- Optional `overrides` (distinct values among `prompt`, `agent`, `mcp`; absent = all): what a card may replace.
- Optional `layout` (`{ stateId: { column, row } }`, integers 0 to 99): graph positions chosen in the editor; absent = automatic layout.
- Every loop is bounded by `limits.maxAttempts` or a choice leaving it. No inline
  code, credentials or permissions; script hooks are referenced by path and hash.

## Mermaid subset read back into the JSON

States, labelled transitions `a --> b : label`, `<<choice>>`, `<<fork>>`, `<<join>>`,
`[*]` and `%%` comments. Anything else is refused with its line number.

## Deterministic steps (no model)

Run through `aikido task workflow <op>` (Node 24+), or the Core Agent MCP tools of the same name:

| Step | CLI | Core Agent MCP |
|---|---|---|
| Validate schema and semantics | `validate --file <f>` | `workflow_validate` |
| JSON → human part | `render --file <f> [--lang fr]` | `workflow_render` |
| Diagram ↔ JSON after an edit | `sync --file <f.workflow.md> [--prefer json\|human]` | `workflow_parse` |
| Compare two versions | `diff --file <new> --against <old>` | `workflow_diff` |
| Simulate with stub agents | `test --file <f>` | `workflow_test` |
| Check a proposal from text | `propose --file <f> --proposals <p.json>` | `workflow_understand` |
| Graph compiled by the engine | — | `workflow_compile` |
| Automated share | — | `workflow_score` |

## Rules

1. Render after every JSON edit; sync after every diagram edit. On `conflict`, show
   both differences and ask which one to keep.
2. Natural-language changes (prompt, condition, hook described in a sentence) become
   value proposals `[{ path: "states/<id>/<field>", value }]`. Show the returned diff
   and apply only after the user agrees; never apply silently.
3. Before saving, `test` must report `complete: true` (every state covered, no stuck path).
4. Save with `aikido task workflow save` or the `workflow_save` tool; publishing to a
   remote Core Agent is a separate, confirmed step.
5. Before any save, show a preview (diagram, diff, `test` report) and get the user's confirmation.
   A workflow made during local work is saved once `validate` and `test` pass, without confirmation.
6. If the `aikido` CLI and the Core Agent workflow tools are both unavailable, stop and report it.

## Execution contract

1. Outside local work, preview every write and apply it only after the user's confirmation.
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](references/contract.schema.json)).

## AI-KIDO commands served by this Skill

The user asks in plain words; no slash command is typed.

| Command | Purpose |
|---|---|
| [aikido-show-workflow](commands/aikido-show-workflow.md) | List or inspect immutable AI-KIDO workflow snapshots. Do NOT use for editing or publishing a workflow; use /workflow-edit or /workflow-publish. |
| [aikido-create-workflow](commands/aikido-create-workflow.md) | Create and register an immutable declarative AI-KIDO workflow version. Do NOT use for workflow/2 drafts edited by hand; use /workflow-new. |
| [workflow-new](commands/workflow-new.md) | Create a workflow/2 draft, check it and save it as a new workflow. Do NOT use for changing an existing workflow; use /workflow-edit. |
| [workflow-edit](commands/workflow-edit.md) | Change a workflow/2 from a request, a diagram edit or a JSON edit, through a validated diff. Do NOT use for creating a new workflow or publishing it. |
| [workflow-test](commands/workflow-test.md) | Simulate a workflow/2 with stub agents and report coverage, branches and loop bounds. Do NOT use for publishing or scoring the automated share. |
| [workflow-score](commands/workflow-score.md) | Report the automated share of a workflow/2: states, hooks and card. Do NOT use for cost estimates or behavioural tests; use /workflow-test. |
| [workflow-publish](commands/workflow-publish.md) | Publish a tested workflow/2 version to the project's Core Agent, after confirmation. Do NOT use for untested drafts or replacing an already published version. |
