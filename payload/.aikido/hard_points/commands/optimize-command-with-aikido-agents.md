---
name: optimize-command-with-aikido-agents
description: "Analyze AI-KIDO commands and propose behavior-preserving agent, Kimono and RTK substitutions. Do NOT use for bulk replacements or to change a command's behavior."
hosts: all
---

# /optimize-command-with-aikido-agents

## Fiche

Inventory available technical agents and AI-KIDO commands, identify and rank
equivalent technical substitutions, then preview and apply only the user's
selection. Preserve each command's algorithm, functional steps, features and
expected output. An estimated saving or a static score does not prove
equivalence; never invent measurements.

**Preview and confirmation**: every write follows the preview and explicit approval steps below; nothing is written before approval. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Route through the optimize skill

This command is the thin entry point of the [optimize system skill](../system/optimize/SKILL.md),
for commands, skills and agents alike:

1. **Measure**: `automation-score.mjs` and `token-budget.mjs` on the targets; record the numbers.
2. **Propose**: agent, Kimono and RTK substitutions by the
   [agent substitution procedure](references/optimize-command-agents.md); deterministic steps by
   `compile.mjs` (proposal only).
3. **Apply** only the user's selection, after the preview and approval of that procedure.
4. **Evaluate and keep or undo**: `optimize.mjs --family <id>` compares before/after evaluations,
   returns a plan ID, and `--apply <planId> --revert-ref <ref>` restores rejected prompts.

RTK substitutions first pass the [/check-cli RTK feature gate](check-cli.md#rtk-detection-for-command-optimization)
(`--check --detect-features --dry-run`). When the optimize scripts or evaluations are unavailable, follow the procedure alone and mark
gains as unmeasured.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../system/orchestrator/contract.schema.json)).
