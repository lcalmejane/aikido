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
score does not establish behavioral equivalence. Generated scripts execute
programs without a shell. Steps requiring shell syntax or a shell interpreter
are left unchanged and reported as warnings.

```text
node prompts/hard_points/system/optimize/automation-score.mjs <definition>
```

`dependency-graph.mjs --root <repository> --out <new-json-file>` records
static ES module imports, script hashes and documentation hints in the system
tree. It uses Node's experimental VM parser without executing the modules.
Dynamic imports, script calls and delegation still require review; the report
is not a complete dependency manifest. The command refuses to overwrite an
existing report.

`token-budget.mjs --root <repository> [--packages <build-directory>] [--check]`
reports UTF-8 bytes and the plan's approximate one-token-per-four-bytes
estimate. `--check` exits nonzero when command, agent or aggregate source
context budgets are exceeded. Package measurements use their manifests; the
source context estimate counts whole files and is not an actual host trace.
The current CI reports source budgets without enforcing pre-existing overruns;
use `--check` to enforce them after the optimization gate.

`prompt-score.mjs <markdown-file>` reports static signals for triggering,
clarity, safety, cost and automation. Semantic scope, overlaps and behavioral
correctness are not inferred from these signals.

`distribution/scripts/description-overlap.mjs --root <repository>` lists
descriptions sharing at least three nontrivial words and reports missing or
unparsed descriptions. These are review candidates, not proven conflicts;
`--check` exits nonzero while any candidate or missing description remains.
CI reports the counts without treating candidate word matches as semantic proof.
