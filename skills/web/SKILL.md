---
name: web
description: "Use when downloading a bounded website section and converting it to Markdown or structured JSON in an isolated destination. Do NOT use for searching the Memory Bank or code, or for content whose reuse licence is unknown."
---
When the project has `.aikido/lock.json`, prefer its installed `.aikido/hard_points/` source. Otherwise read the bundled source at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/system/web/SKILL.md`. Never write into the plugin cache. Without a project installation, relative paths and script names below are in `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/system/web/`.


# Web – AI-KIDO Internal Skill

## Description
The AI-KIDO **Web Skill** manages interactions with the Web: site downloading, relevant content extraction, HTML normalisation, and generation of structured responses (plain text or JSON). It enables agents (Claude, etc.) to dynamically retrieve online information while respecting access policies.

## Metadata
- **Name**: Web
- **Version**: 1.6.4
- **Author**: AI-KIDO Team
- **Category**: system / web
- **Metadata tokens** ≈ 100

## Instructions
1. **Identify the target URL** – The agent must detect a URL in the query or receive the URL as a parameter.
2. **Invoke Node directly** – run `node .aikido/hard_points/system/web/script/download_site.mjs <url> <depth> [prefix] [--out directory]`, using [`download_site.mjs`](../../payload/.aikido/hard_points/system/web/script/download_site.mjs). Pass arguments separately, never interpolate a shell command. For an installed skill, provide `--out` pointing to the project output directory, outside the installed skill.
3. **Convert the HTML** – the engine uses real `wget` (including robots.txt and link conversion) and `pandoc` for Markdown; do not simulate their behavior.
4. **Format the output** – return the result either as plain text or JSON according to the requested `format` parameter.

## Resources
- **Engine**: [`download_site.mjs`](../../payload/.aikido/hard_points/system/web/script/download_site.mjs)
- **Dependencies**: stable Node.js 24+, `wget`, `pandoc` in PATH.
- **Platforms**: POSIX environment required. Native Windows is explicitly rejected before dependency probes or filesystem effects; use WSL instead. Portable path helpers do not imply Windows readiness.
- **Similar Skills**: [`analyse`](../../payload/.aikido/hard_points/system/analyse/SKILL.md#L1), [`search`](../../payload/.aikido/hard_points/system/search/SKILL.md#L1)

## Available commands

- [`/download-site`](../../payload/.aikido/hard_points/system/web/commands/download-site.md): Downloads a website and converts its content to Markdown

## Usage

### Via command
```text
/download-site https://example.com 2
```

### Via programmatic invocation
```python
result = invoke_skill("web", {
    "url": "https://example.com",
    "format": "json"   # or "text"
})
```
The Skill activates automatically when a query contains a URL or when an agent explicitly invokes `invoke_skill("web", …)`.

## Notes
- **Storage**: Markdown/media persist in `.aikido/hard_points/web/` by default, or the explicit `--out` directory, with wget's domain/port hierarchy. The output cannot be inside the installed skill. Existing site directories, files or symlinks cause an explicit conflict; no overwriting.
- **Limits**: no byte quota is implemented. Prefer depths 1–3; depth 0 means unlimited recursion in wget.
- **Policy compliance**: wget is explicitly configured with `robots=on`. This does not verify a license or grant permission to reuse content; the caller must check authorization.
- **Failures**: dependency checks precede filesystem/download effects; any download, conversion, publication or cleanup failure returns nonzero. Conversion failures publish nothing. Only the unique private staging directory is cleaned.
- **Encoding**: output always in UTF-8.

## Associated Aikido Agents
- No Aikido agent currently uses this Skill.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../../payload/.aikido/hard_points/system/orchestrator/contract.schema.json)).
