# Explore-bank native search reference

Use this reference after the [current agent protocol](../agent-aikido-explore-bank.md)
selects native fallback. The host's permissions and requested scope prevail.

## Discovery

- For location-only requests, a current project structure index may resolve
  paths directly. For content searches, filename matches are prioritization
  hints, not a substitute for searching the approved content scope.
- If an index is missing, stale or incomplete, use the host's available scoped
  search and file actions. Never infer absence solely from an index.
- Select file-only results for precise location queries, bounded context for
  explanatory queries and counts only when the host supports them. If counts
  are unavailable, rank by relevance without pretending they were measured.
- Exclude this agent's own definition, private stores and other excluded
  paths. Skip unreadable or binary formats and report missing coverage.

## Controlled reading

- Prioritize filename and content matches in the approved scope, then inspect
  the best candidates with bounded line-numbered excerpts.
- In QUICK mode, start with three to five relevant files, keep summaries to one
  short sentence each, and extend to an explicit relevant link only if the
  caller's budget permits. Do not treat this initial bound as exhaustive.
- In DEEP mode, expand to the required files, inspect relevant metadata,
  constraints and cross-references, and report conflicts and coverage.
- Cache evidence already read within the current request, avoid duplicate
  retrieval and cycles, and stop with a partial result if the actual budget is
  exhausted. Batch independent lookups when the host supports it.

## Result

Organize findings by domain and include path and line citations, the backend,
coverage, exclusions and limitations. Distinguish no matches in a searched
scope from unsearched or inaccessible content. Cite relationships only when
supported by evidence; request or report truth evaluation for conflicts.
Never report estimated token, latency, relevance or cache figures as measured.
