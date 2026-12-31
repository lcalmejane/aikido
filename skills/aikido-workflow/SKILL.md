---
name: aikido-workflow
description: "Use when writing, editing, testing, scoring or publishing an AI-KIDO workflow/2 definition (.workflow.md), from a command, the editor or the file itself. Do NOT use for task cards themselves; use aikido-tasks."
---
When the project has `.aikido/lock.json`, prefer its installed `.aikido/hard_points/` source. Otherwise read the bundled source at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/system/aikido-workflow/SKILL.md`. Never write into the plugin cache. Without a project installation, relative paths and script names below are in `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/system/aikido-workflow/`.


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
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../../payload/.aikido/hard_points/system/orchestrator/contract.schema.json)).
