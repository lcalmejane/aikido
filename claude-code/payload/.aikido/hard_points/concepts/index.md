# Hard Points - Fundamental Concepts

> **Status**: Hard Points - Immutable truths
> **Priority**: Absolute - Cannot be questioned

## Overview

This directory contains the **validated fundamental concepts** that have been promoted to Hard Point status in the AI‑KIDO system. These concepts constitute immutable truths that cannot be modified without explicit validation.

## Promotion Rules

A concept becomes a Hard Point when:

1. **Critical Validation**: The concept has been tested and validated under critical conditions
2. **Proven Stability**: No modification needed for 3+ usage cycles
3. **System Impact**: The concept influences major architectural decisions
4. **Established Consensus**: Unanimous agreement on the concept's immutability

## Standard Format

Each conceptual Hard Point must follow the format:

```markdown
# Hard Point: [Concept Name]
> Promoted on: YYYY-MM-DD | Validated by: [Authority] | Origin: [Reference gen/concepts/]

## Frozen concept
[Immutable definition of the concept]

## Justification of immutability
[Why this concept cannot be modified]

## Impact and dependencies
[System elements that depend on this concept]

## References
[Links to the original truth tables]
```

## Available Concept Hard Points

- [Code Economy](code-economy.md) — smallest complete change, shared-cause fixes and protected quality
- [Agent Economy](agent-economy.md) — reliable conclusions, useful retries, compact tools, targeted context and bounded delegation
- [Task Preparation](task-preparation.md) — observe, plan, carry out, adapt by passes sized to the task, stable facts prepared once, context chosen from what the session exposes

## Promotion Process

To promote a concept from [`../gen/concepts/`](../../gen/concepts/) to this directory:

1. Identify the candidate concept in `/gen/concepts/`
2. Validate the promotion criteria
3. Create the Hard Point file with justification
4. Update this index file
5. Reference from [`../index.md`](../index.md)

---

**REMINDER**: Hard Points have absolute priority over all other rules in the AI‑KIDO system.
