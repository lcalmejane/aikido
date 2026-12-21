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
`tools.md` (*Project topology*). Its settings and default values are recorded by `/init-aikido`.
Read them instead of exploring again.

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
