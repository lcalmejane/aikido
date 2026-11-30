---
description: Check scoped Memory Bank documentation against its sources, report drift and optionally remediate approved findings. Do NOT use for a general AI-KIDO compliance audit or an update migration.
hosts: all
---

# /check-truth

## Fiche

Compare documentation with its authoritative sources, identify conflicts and
missing documentation, and propose evidence-based corrections. A check does
not itself authorize rewriting content. `--dry-run` performs no writes,
including headers and reports.

**Preview and confirmation**: every write follows the preview and explicit approval steps below; nothing is written before approval. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Usage and scope

`/check-truth [--file <path> | --domain <domain> | --search <keyword>]
[--code-path <path>] [--force-check] [--dry-run] [--verbose]`

Select one primary scope: `--file` checks one document, `--domain` the
corresponding `.aikido/gen/` domain except indexes, and `--search` matching
documents in concepts, techniques and use cases. With `--code-path` and no
primary scope, inspect the specified code and its documentation; with a file
or domain, use it to constrain related code analysis. With no scope, check
`.aikido/gen/`. Reject incompatible or unsafe inputs rather than guessing.
Use scope-first and the Kimono capability gate; do not inspect personal
`.aikido/spec/` as a source unless explicitly activated.

## Procedure

1. Inventory scoped documents and their headers, truth sources and referenced
   files with [explore-bank](.aikido/hard_points/agents/agent-aikido-explore-bank.md) when
   available, otherwise report a scoped direct fallback. For code analysis,
   locate principal modules, classes and functions and related documentation;
   distinguish documented, partial and missing items.
2. Unless `--force-check` is set, skip a document only if it is marked
   up-to-date, its last check is less than 90 days old, all referenced sources
   are accessible and demonstrably unchanged since that check, and the scope
   is unchanged. Missing metadata, unavailable sources, stale checks and
   changed sources require review. Report skipped documents separately; a
   fast-path skip is not a new validation.
3. For each document requiring review, compare it with its cited code, specs,
   tests, configuration and official external contracts as appropriate.
   Consult [truth-evaluator](.aikido/hard_points/agents/agent-aikido-truth-evaluator.md) when
   available. Record coherent, minor drift, major conflict or incomplete
   evidence, with source locations, scenario, authority and recommended
   action. Do not invent confidence percentages or treat implementation as
   normative when requirements disagree.
4. For a code scope, prioritize confirmed documentation gaps by impact and
   evidence, identifying the code, suggested document type and location.
   Never claim complete coverage for inaccessible or unanalyzed sources.
5. Present a report with scope, counts, fast-path skips, findings, conflicts,
   gaps, inaccessible files, errors and prioritized recommendations. Include
   token usage or duration only if actually measured. `--verbose` adds
   evidence; `--dry-run` ends here without creating a report file or changing
   metadata.
6. In normal mode, preview proposed header updates and ask permission before
   applying them. Use [doc-header](.aikido/hard_points/agents/agent-aikido-doc-header.md) when
   available or an authorized equivalent. Update only actually reviewed
   documents with verified status and source references; do not mark
   unresolved conflicts up-to-date. Report skipped or failed writes.
7. Offer report only, remediate all identified drifts and conflicts, remediate
   major conflicts only, or create missing documentation. Show exact proposed
   paths and changes and obtain approval before mutation. For corrections,
   preserve unrelated content, document source evidence and validate changed
   files with [validator](.aikido/hard_points/agents/agent-aikido-validator.md) when permitted;
   do not mark them current if validation is incomplete. For approved gaps,
   invoke [bank-populate](.aikido/hard_points/agents/agent-aikido-bank-populate.md) only after
   the final gap report, using verified capabilities.
8. In normal mode, save the final report under
   `.aikido/spec/check-truth-<date>.md` only with write permission and without
   overwriting an existing report. Report actual actions, failures and the
   saved path; if saving is unavailable, return the report and explain why.

Missing files, denied access, unavailable agents and failed validation must
remain visible in the report. Continue other independent files when safe; do
not silently retry, assert success or substitute unverified results.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
