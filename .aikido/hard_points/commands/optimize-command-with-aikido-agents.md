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

## Discovery

Require an initialized AI-KIDO Memory Bank and
`.aikido/hard_points/commands/`. Discover the actual calling host and executor
capabilities, not the model or an installed directory. Apply the
[Kimono capability gate](../system/search/SKILL.md#kimono-capability-gate)
and record status, verified tool bindings and feature flag when known; an
unknown inventory is not evidence of absence. Follow its corpus, snapshot,
worker-permission and native-fallback rules.

Run the [/check-cli RTK feature gate](check-cli.md#rtk-detection-for-command-optimization)
with `--check --detect-features --dry-run` for the calling host. Record
`featureFlags.rtk`, stop on detection errors, and report wrapper conflicts
without repairing them. RTK must not change exact or exhaustive output, feed
a parser lossy output, or be double-prefixed. Templates retain runtime
discovery and the OFF fallback; never bake in this machine's flag.

Inventory `agent-aikido-*.md` technical personas and command `.md` files,
excluding backups and reports. Extract agent specializations, use cases and
capabilities, and each command's description, size, phases and agents.
Delegate a scoped inventory to `agent-aikido-explore-bank` in deep mode
only when actually callable and permitted; otherwise perform the inventory
directly. Do not assume delegated workers inherit the caller's tools.

## Analyze and choose

Match each command's manual patterns to verified agent capabilities. Propose
only substitutions that preserve all behavior: exploratory multi-file scans
may use explore-bank; comparisons, classifications, validations and document
population may use their corresponding available specialist. Prefer direct
search for a single location or an exact result. Treat Kimono retrieval and
eligible RTK output substitutions separately, preserving fallback and output
shape. When creating or modifying a skill or scripts, follow the
[Node tooling standard](../system/Skills.md#default-tooling-standard-nodejs);
report non-Node entry points as migration gaps rather than rewriting them.

Report available agents, commands analyzed, opportunities, exclusions and
per-command phase, replaced pattern, proposed agent or tool, complexity and
evidence. Rank HIGH for at least three opportunities and estimated gain above
40%, MEDIUM for two opportunities or 20–40%, otherwise LOW; if no defensible
estimate exists, mark gain and dependent priority unmeasured rather than
guessing. Show details for the top five, with separate RTK and Kimono results.
State whether each gain is estimated, measured or unmeasured; historical
figures are not current measurements.

Ask the user to select all opportunities, HIGH priority, named commands, one
command, dry-run, or cancel. Show the exact proposed changes, affected command,
mapping and report paths, backup paths, conflicts and estimated gains. Obtain
explicit approval before any write. Dry-run ends after previews: it writes no
feature flag, command, mapping, backup or report.

## Apply and validate

After approval, refresh the feature gate without `--dry-run`; if RTK
availability changed, revise affected proposals and obtain approval again.
For each selected command:

1. Read the current command and mapping, check they still match the preview,
   and refuse to overwrite existing backup paths. Create separate `.bak`
   backups for the command and any mapping being changed.
2. Apply only approved substitutions at the identified phases, retain
   algorithm and output, update the frontmatter and agent summary as needed,
   and preserve the Kimono and RTK runtime gates and fallbacks.
3. Validate AI-KIDO rules, command line limit, agent format and placement,
   frontmatter, agent summary, RTK exact-output restrictions and Kimono
   executor bindings. Use `agent-aikido-validator` if actually available;
   otherwise validate directly. Report the score and violations. Below 90%,
   offer corrections or an explicitly approved targeted restoration; do not
   continue as if validation succeeded.
4. Update the approved `.claude/commands/` mapping and, when needed,
   `commands_list.md`. Write the approved per-command report in
   `.aikido/hard_points/commands/reports/`, including changes, measurements,
   validation, backup paths and RTK/Kimono status.

On analysis or write failure, report the exact error and completed changes,
retain backups and offer retry, skip or cancel. Restoration requires inspecting
the exact backup and destination and explicit approval; never bulk-restore or
overwrite later edits.

## Report

Summarize analyzed and changed commands, agents added, per-command outcomes,
validation, changed paths and backups. Separate measured gains from estimates
or unmeasured results. List failures and tests still needed; suggest testing
the optimized commands and reviewing the reports before any commit.
