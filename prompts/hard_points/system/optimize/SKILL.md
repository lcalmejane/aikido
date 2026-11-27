---
name: optimize
description: "Measure prompt automation and compile deterministic steps into reusable scripts. Do not use for bulk file replacements; use refactoring."
---

# Optimize - System Skill

Runtime: Node.js 24+ with no external dependencies.

`automation-score.mjs` measures the static automation share of a Markdown prompt
or workflow. `compile.mjs` proposes scripts for deterministic steps and returns
the rewritten definitions and generated script sources without applying them.
Review generated commands and validate their behavior before use; a static
score does not establish behavioral equivalence.

```text
node prompts/hard_points/system/optimize/automation-score.mjs <definition>
```
