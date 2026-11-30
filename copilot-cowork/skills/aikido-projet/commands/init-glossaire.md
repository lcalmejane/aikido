---
description: "Create or update a domain-organized project business glossary from cited sources. Do NOT use for a general AI-KIDO glossary or RACI initialization."
hosts: all
---

# /init-glossaire

## Fiche

Create or update business glossaries under `.aikido/gen/concepts/glossaires/`,
organized by domain and expert persona. Require an initialized Memory Bank and
accessible business sources. Preserve existing content and never present
unverified source credibility or compliance as measured.

**Preview and confirmation**: every write follows the preview and explicit approval steps below; nothing is written before approval. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Procedure

1. Inspect existing glossaries, personas and business domains using the
   [explore-bank agent](.aikido/hard_points/agents/agent-aikido-explore-bank.md) when available.
   Apply scope-first and the Kimono gate. If delegation is unavailable, perform
   the equivalent scoped inspection and report the fallback.
2. With the [truth evaluator](.aikido/hard_points/agents/agent-aikido-truth-evaluator.md), or
   a documented manual source review, identify authoritative business code,
   documentation and tests. Extract domain-specific terms from classes,
   interfaces, enums, constants, business comments, documentation and
   Given/When/Then scenarios. Exclude generic AI-KIDO, technology,
   architectural and development vocabulary. Cite sources, mark unresolved
   contradictions, and do not invent definitions or credibility scores.
3. Show extracted terms, ambiguities, acronyms and exclusions; ask whether to
   continue. If none are found, offer manual entry instead of creating empty
   glossaries. Let the user add `term | definition | domain | context`.
4. With the [RACI delegator](.aikido/hard_points/agents/agent-aikido-raci-delegator.md), or a
   documented manual classification, group terms by business domain and map
   them to existing expert personas. Estimate paths and sizes, propose
   sub-domain splits above 400 lines, and ask the user to approve the
   structure. If a persona is missing, propose its creation separately.
5. Preview all new or changed files, including changes to existing glossaries,
   indexes and personas. After explicit approval, create or update the
   navigation index and domain glossaries without overwriting unrelated
   content. Each glossary stays within 500 lines and contains alphabetized
   terms with concise definition, context, example and related links, category
   index, distinctions between confusing terms and cited sources.
   The glossary index provides domain/persona navigation, term and category
   lookup, and actual source and term counts.
6. With user agreement, integrate links into `.aikido/gen/concepts/index.md`,
   `.aikido/index.md` and mapped personas, preserving unrelated content.
7. Validate the specific changed files with
   [validator](.aikido/hard_points/agents/agent-aikido-validator.md) when available, otherwise
   perform and report a manual equivalent if permitted. Check line limits,
   required metadata, location, navigation and bidirectional persona/index
   links. Fix confirmed issues within the approved scope; report unchecked
   rules and remaining failures. Split files exceeding the limit. Report
   created and updated paths, actual term/domain counts, unresolved conflicts,
   validation results and unavailable capabilities. Do not claim full success
   if integration or validation is incomplete.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
