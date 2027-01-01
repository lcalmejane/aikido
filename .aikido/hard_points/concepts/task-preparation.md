# Hard Point: Task Preparation

> Promoted on: 2026-12-21 | Validated by: AI-KIDO Architect | Origin: harness benchmark

**Navigation**: [Concepts](index.md) · [AI-KIDO guide](../ai-kido.md) · [Agent Economy](agent-economy.md) · [Search](../system/search/SKILL.md)

## Frozen concept

Preparing is part of the method: **observe, plan, carry out in small steps, adapt**. The
preparation is itself sized to the task: it never costs more than what it saves, and for a
small task the best preparation is none.

### Passes, each one only if the previous one calls for it

| Pass | When | What | Cost |
|---|---|---|---|
| 0. Size | always, in thought, from the request alone | small and clear (one place, known change, one answer)? Act directly. | none |
| 1. Profile | the task is not small | one line: nature (find, change, rename, document, build), precision (exact or overview), scope (file, folder, project), risk (read, local write, shared write). It sets the route and the checks, and goes into every subagent brief. | one line, no tool call |
| 2. Plan | several parts, a shared write, or an error that would cost more than planning | read the *Project topology* of `tools.md` and the settings page of the Memory Bank, then split into parts, agents or cards with the files each one writes | a few reads |

Never run a pass that costs more than the work it prepares. Precision **exact**: when two
candidates appear, keep the one the request's words describe and name the other. Precision
**overview**: add no check.

### Stable facts are prepared once

The project's shape (files, languages, folders, packages) is computed by a script into
`tools.md` (*Project topology*). Its settings and default values are recorded by `/init-aikido`
in one page, each line citing its file, under the commit it was checked at. Read them instead of
exploring again.

They stay true without a model and without a global recompute:

| When | Who | What |
|---|---|---|
| Any time, free | [`freshness.mjs`](../system/structure/scripts/freshness.mjs) | rewrites the topology when the shape changed (`--write`); lists the settings lines whose cited file changed since the checked commit |
| A value is needed | the agent that reads it | a line listed as stale, or a value missing from the page, is read in its file, then the line is fixed or added |
| A setting is added or changed | the agent that changes the code | updates its line in the same change |
| After a large rework | `/check-truth` | re-checks the whole page and moves its checked commit |

A stale value is worse than a missing one: never answer from a line listed as stale.

### Context is bought once

Every token an agent receives is read again at each of its turns. Before delegating or starting a card, look at
what the session **exposes** and take the matching line; a line whose tool is absent is skipped, never searched for.

| Exposed | Use | Otherwise |
|---|---|---|
| Kimono (search and file tools) | begin one snapshot, put its `snapshotId` in every brief. One question that needs symbols, passages and callers: `pack: true` when the schema has it; several questions: one `queries` batch, then one `ranges` read | paths and line ranges found once by the coordinator, copied into the briefs |
| Kimono semantic index ready | look for a role or a behaviour by meaning; a known name stays a literal search | literal search with the words the code would use |
| Agents that inherit the conversation (fork) | when the part needs most of what was already read or decided, or ends in about ten turns: the inherited start is read from the cache, then again at every turn | a fresh agent with a brief |
| Agent types with few tools | long part with a short brief: [`agent-aikido-card-lead`](../agents/agent-aikido-card-lead.md). A general agent pays at its start for the description of every exposed tool, uncached | the general agent, with the brief |
| Readable transcript of the conversation | `node .aikido/hard_points/system/orchestrator/conversation.mjs pack "<text of the card>"` proposes what the person said about it, by words and by meaning, within a budget: keep in the brief only the lines that decide the work. The worker looks up the rest with `search "<words>"` | copy the few decisive sentences into the brief |
| Tool to question the caller or a peer (`agent_ask`, the message tool of the host) | start light: the brief holds what decides the work and names who to ask; the worker groups its doubts in one question | the brief also holds the rules and decisions the part may meet; the worker states its assumptions |
| Agents that can be continued | the follow-up of the **same** part goes to the same agent, with only what changed ([reuse](../system/orchestrator/swarm.md#reuse-lifecycle)) | a fresh agent with the brief, the previous report and the difference |
| Prompt cache of the host or provider | keep the start of the requests identical: same model, same tools, common part first; add at the end instead of rewriting | same order, it costs nothing; promise no saving |
| Output filter (context-mode, RTK) | long output goes through it; keep the answer, search the rest later | filter in the command itself |
| TAM or another test bench | replay what the change touches; compare with the kept results, never replay an unchanged baseline | the tests of the changed files, the whole suite once at integration |
| Presence or progress channel | send state changes there, not in the conversation | one short report at the end |

**Brief of a lead agent**, in this order, so that the briefs of one batch share the longest possible start:

1. Common part, word for word the same in all: goal, rules and forbidden actions, `snapshotId`, `tools.md` lines, report format.
2. Own part: card id, prompt, `acceptanceCriteria`, files it alone writes, starting points as `path:start-end` with the reason
   to read them, what is already ruled out.

Give paths and ranges, not file contents, except a few lines that decide the work. Never paste a transcript or a whole
page of the Memory Bank. The report is a few lines: changes, proof per criterion, what is unverified.

### The plan is a starting point, discovery steers

Predict and prepare just enough to start well, then let discovery lead. The plan is a hypothesis:
leave it whenever what you find justifies a gain (a shorter route, a better tool, a wider or
narrower scope), as long as the work converges, each step bringing the result closer. When it no
longer converges, take the next pass once. Too much prediction breaks the power of adaptation.

## Justification of immutability

A rule applied to every task costs every task: in the harness benchmark, a general "check what you
found" rule raised time, cost and turns without making answers more reliable. Choosing the route
before the first call is what lowered turns and searches. Sizing the preparation keeps that gain
and spends planning only where it pays.

## Impact and dependencies

Applies to all agents, personas, skills, commands and tools, through the AGENTS.md block,
[search](../system/search/SKILL.md), [optimize](../system/optimize/SKILL.md) and `/init-aikido`.

## References

- [Agent Economy](agent-economy.md) — budgets of tokens, attempts and delegations
- [Scope-first Search Rule](../system/search/scope-first.md) — search scope
