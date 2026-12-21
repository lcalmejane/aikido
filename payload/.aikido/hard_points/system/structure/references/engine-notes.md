# Structure engine notes

Reference for the [structure skill](../SKILL.md). Load only when the detail is needed.

## Runtime

- **Node.js ≥24** – tree generation, metadata formatting, change monitoring,
  index generation and orphan cleanup, without jq or bc.
- **Git** – required by by-id generation, project-tree generation and the
  watcher to interpret `.gitignore` files, including nested rules and
  negations. A temporary isolated Git directory is used even for a project
  that is not itself a Git repository; paths are passed unchanged through
  NUL-delimited `check-ignore --stdin` queries (directory paths are not given a
  synthetic trailing slash). A separate direct-Git oracle covers nested
  negations, special names and directory queries; missing Git is an error.


## Scripts

- [`clean-orphans.mjs`](../scripts/clean-orphans.mjs) – cleans orphaned by-id index entries; `--dry-run`, `--confirm`, `--verbose`, and `--rebuild` can be combined.
- [`generate-index-by-id.mjs`](../scripts/generate-index-by-id.mjs) – generates the 16 by-id batches using Git for `.gitignore`; generated indexes, common caches and `.env*` files are excluded. Generation is sequential; the former shell entry points are removed.
- [`generate-all-indexes-v3.1.mjs`](../scripts/generate-all-indexes-v3.1.mjs) – builds and cross-validates all indexes in a private temporary directory, then publishes them with rollback for ordinary errors.
- [`update-incremental.mjs`](../scripts/update-incremental.mjs) – accepts changed
  paths but currently performs a full rebuild for consistency. It reports this
  fallback; targeted incremental updates and their performance are not implemented.
  Its former shell adapter is removed.
- [`generate-index-by-path.mjs`](../scripts/generate-index-by-path.mjs) – regenerates path-to-ID batches from all 16 validated by-id batches; its former `.sh` adapter is removed.
- [`generate-secondary-index.mjs`](../scripts/generate-secondary-index.mjs) – regenerates alphabetical, directory or type references from validated by-id batches; invoke with `alpha`, `directory` or `type`. The three former shell adapters are removed.
- [`generate-index-master.mjs`](../scripts/generate-index-master.mjs) – validates all secondary references against by-id before atomically replacing the master. Its former shell adapter is removed.
- [`generate-project-tree.mjs`](../scripts/generate-project-tree.mjs) – Node engine for the legacy V2.1 JSON schema; output arguments are relative to the caller's working directory, while `PROJECT_ROOT` defaults to the script's project root. The former shell launchers are removed; from the project root invoke `node .aikido/hard_points/system/structure/scripts/generate-project-tree.mjs [output-file]`.
- [`format-file-metadata.mjs`](../scripts/format-file-metadata.mjs) – read-only replacement for the removed `format-file-metadata.sh`; accepts `<file_path> <tree|agents>` and writes one formatted line to stdout.
- [`watch-changes.mjs`](../scripts/watch-changes.mjs) – Node directory-tree watcher; supports `watch`, `start`, `status`, and `stop`. Its former shell adapter is removed.
- [`watch-daemon.mjs`](../scripts/watch-daemon.mjs) – authenticated daemon lifecycle and control, used by the watcher.

## Kimono type mapping

Kimono types are finer than the V2.1 `type` field. Map them when a V2.1 consumer
(`by_type`) needs the legacy vocabulary:

| Kimono type | V2.1 `type` |
|---|---|
| `agent`, `concept`, `technique`, `use_case`, `hard_point` | same |
| `command`, `md`, `readme`, `changelog`, `skill` (Markdown) | `markdown`, or the memory-bank type of its folder (`hard_point` under `hard_points/`) |
| `shell` | `script` |
| `json` | `config` |
| any other type | `file` |

`README.md` and `SKILL.md` keep their own type in Kimono even under
`hard_points/`; the folder rule of the local script wins only for V2.1 output.
A project can refine natures with `KIMONO_TYPES_FILE` (glob rules, optional
`head` regex on the first 2 KB); the MCP returns them in its `types` legend.

## Engine behaviour

- **Secondary publication**: batches are staged before replacement, with rollback on ordinary failures. Changes across multiple files are not crash-atomic; prevent concurrent readers and writers. Each generator updates only its own index; the master and incremental updates remain separate.
- **Full publication**: a complete index is generated and validated before replacing existing generated files. Ordinary publication errors trigger rollback; a crash or concurrent filesystem changes can still leave mixed output, so prevent concurrent readers and writers. Unrelated files in index directories are preserved.
- **Master routing**: use `hash_tables.by_name[name].batch` for exact names, and all `batches` in by-path or by-type routes. The legacy `batch` field points only to the first batch. Generate the master only after all secondary indexes are current.
- **By-id scope**: `.gitignore` evaluation uses an isolated Git directory, not
  repository-local `info/exclude` or a user's global ignore configuration.
  Symlink entries are not indexed. Unsupported filenames, inaccessible files,
  detected file changes and ID collisions stop generation. File checks cannot
  prevent every hostile concurrent filesystem race; prevent concurrent writers.
- **Project tree JSON**: standard cache/build, `.env*`, log, swap and temporary
  paths plus Git-evaluated `.gitignore` rules (including negations and nested
  files) are excluded. Git is required; global excludes and repository-local
  `info/exclude` are deliberately disabled. Ignored directories are filtered
  before descent. Symlinks are skipped, unreadable or changing files stop the
  scan, and the selected output is replaced atomically only after generation.
  Symlink/non-file outputs are refused; the output parent must already exist.
  The JSON file remains the primary result; the historical human-readable size
  line is also written to stdout.
- **Metadata parity**: V2.1 project-tree and by-id entries count a final
  unterminated text line, classify `.mjs` as `script`, and use UTC `YYYY-MM-DD`
  modification dates. Other metadata can differ where the generators have
  distinct legacy contracts (for example text/binary detection and
  `check_status` heuristics).
- **Metadata formatting**: the Node engine preserves the `tree` and `agents`
  formats and their stdout/error exit contract. Text detection uses valid UTF-8
  without binary control bytes; only a missing path receives the friendly
  not-found message, while permission and other inspection/I/O errors remain
  visible. The helper does not modify input files.
- **Watcher**: non-recursive `fs.watch` handles are installed per visible
  directory, after Git evaluates applicable root and nested `.gitignore`
  rules. Git is required; global excludes and repository-local `info/exclude`
  are disabled. Built-in exclusions apply. All visible changes can stale the
  generated index and therefore trigger a full V3.1 rebuild after the
  `--batch-timeout` delay, expressed in seconds. Missing event names and
  inspection failures are logged and cause a conservative rebuild. Rebuilds
  are serialized; stopping closes watchers and waits for active/queued
  publication instead of killing a generator. Startup reports Git failures
  instead of reducing them to a readiness timeout. Notifications are logged;
  no agent is invoked.
  Daemon state and logs are confined to `.aikido/spec/system/structure/cache`,
  whose components must not be symlinks. A per-root exclusive start lock
  remains for the daemon lifetime to prevent concurrent instances. Status and
  stop require a token-authenticated, HMAC-proven loopback identity matching
  the stored PID and root. The watcher never signals a PID; unverifiable state
  or locks cause an explicit refusal and require manual recovery. This protects
  against stale/reused PIDs and ordinary unrelated listeners, not a hostile
  process running as the same user that can read the mode-0600 token files.
  Foreground watch exits cleanly on SIGINT/SIGTERM. An old PID-only state file
  requires manual cleanup; it is never trusted as a signal target. The old `test` subcommand is deprecated because it
  could trigger project-wide regeneration; use isolated Node tests instead.
- **Compatibility**: removed shell entry points must be replaced with their
  documented Node invocations. Historical architecture examples are not
  current entry points.
