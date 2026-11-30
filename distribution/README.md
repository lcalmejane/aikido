# AI-KIDO distribution

AI-KIDO can be installed into a project for the assistant you use. Each
package contains the host integration and the shared runtime used to initialize,
update, or remove AI-KIDO project files.

## Runtime and execution

The distribution scripts use Node.js and do not bundle a Node executable. The
new shared-runtime baseline is stable Node.js 24 or newer; the compatibility
matrix tests this baseline but is not evidence that every host provides Node or
grants command access. Check `node --version` in the actual executor before invoking a
script. `/check-cli` reports the version and executable of its own process as
`nodeRuntime`; that does not verify a different agent, container or remote host.
If Node or command execution is unavailable, report the blocked operation and
use a documented equivalent only when it preserves the result. Never install
Node or change permissions without approval.

Use dependency-free Node.js modules for new deterministic shared engines when
practical. Keep host adapters thin, validate inputs, return bounded versioned
JSON and explicit errors, and separate read-only planning from approved writes.
When packaging system skills, the build copies the shared private Task Store
boundary module into each skill that imports it and rewrites that import to
the skill-local `_shared/` copy. The canonical source remains in `structure/`;
the `search` and `analyse` packages also include the plan validator and its
Git-ignore helper there. Host synchronization uses the same import rewriting
and shared modules so that it does not change installed package files. Other
cross-skill dependencies still need their own packaging treatment.
The distribution build reads `payload-files.json` rather than invoking Git;
it can build from a complete source export without a checkout. When tracked
hard-point files or explicit runtime references change, run
`node distribution/scripts/payload-manifest.mjs --write` in a Git checkout and
include the updated manifest. CI checks it with `--check`.
The former non-Node AI-KIDO script entry points are removed in this migration:
update external callers to the documented Node commands. Validate platform
behavior and do not assume that changing languages reduces tokens or latency.

`scripts/check-aikido-consumer.mjs --root <consumer> --package <build-package>
--version <expected-version> --mapping <relative-json> --provenance <relative-json>`
checks a consumer against a validated build package. The mapping is a
`{"schemaVersion":1,"files":{"consumer/path":"source/path"}}` object,
using the source path from the package's `payloadFiles`, maintained separately
from the consumer's provenance. The provenance records `source.repository`,
`source.package`, `source.version`, `source.commit` and each target's `path`
and `sha256`. The check rejects a root `.aikido/`, missing or extra provenance
entries, changed copies, and mismatches with the package. A matching build proves
consistency with that build, not independent authenticity of its claimed commit.
Consumer CI adoption remains a separate migration step.

The experimental `evals/adapters/core-agent-local.mjs` supports the prepared
`explore-bank`, `explore-code`, `truth-evaluator` and `validator` cases and requires `AIKIDO_EVAL_PROBE` to point to
the separately prepared local Core Agent probe. It rejects incomplete usage,
changed fixtures, unexpected routes and mismatched tool evidence. The probe
must use the local evidence proxy; captured tool inputs and outputs may contain
source content and must stay in protected local storage. This adapter does not
approve draft evaluations. The experimental `evals/adapters/local-reviewer.mjs`
uses a separate model request and requires `AIKIDO_EVAL_REVIEW_DIR` to be a
private directory; it stores review evidence there. It uses the same local
Bonsai model, so its independent execution does not eliminate correlated model
errors. An observed false positive is carried as a limitation in each review;
review its decisions before approving any evaluation.

GitHub CI and publishing execute JavaScript directly with `shell: node {0}`.
The shared runner, `distribution/scripts/ci.mjs`, expands test lists through
Node filesystem APIs and launches executables with argument arrays, never a
command interpreter. Git, npm and the approved Claude validator remain native
tool dependencies. Publishing remains manual and refuses existing release tags
or an existing temporary worktree; branch and tag are pushed atomically.

## Source version maintenance

`npm/package.json` owns the release `version` and the separate hard-point
`formatVersion`. From the repository root, run
`node distribution/scripts/version-sync.mjs --check` to report out-of-sync
metadata, or `--write` to update it. The check runs in CI and before release.
Skill `metadata.source` values must be JSON-quoted YAML strings; examples in
document bodies and private Task Stores are not rewritten.

## Choose an assistant

See the [host integration guide](docs/host-integrations.md) for package
selection and installation steps. Assistant-specific instructions are available here:

- [Claude Code](docs/host-integrations.md#available-integrations)
- [Claude Cowork](adapters/claude-cowork/README.md)
- [VS Code / GitHub Copilot](docs/host-integrations.md#available-integrations)
- [GitHub Copilot coding agent](docs/host-integrations.md#available-integrations)
- [Codex CLI and IDE](adapters/codex/README.md)
- [Kiro CLI](adapters/kiro-cli/README.md)
- [Zoo Code](adapters/zoo-code/README.md)
- [Devin / Windsurf](adapters/devin/README.md)
- [Cursor (Grok Build)](adapters/cursor/README.md)
- [OpenCode](adapters/opencode/README.md)
- [Hermes Agent](adapters/hermes/README.md)
- [Pi Coding Agent](adapters/pi/README.md)
- [AWS Transform custom (atx)](adapters/atx/README.md)
- [Amazon Q Developer](adapters/amazon-q/README.md)
- [Google Antigravity](adapters/antigravity/README.md)

## Install with npm

`npx @aikido-method/cli init --yes` selects the bundled package, installs the method and
wraps every assistant CLI detected locally; `aikido sync` repeats the wrapping
when a CLI is installed later. See [`npm/README.md`](npm/README.md).

## Initialize a project

Keep the selected package outside the project. Preview the bootstrap plan and
review the files it will add or update:

```text
node /path/to/package/scripts/bootstrap-plan.mjs  --root /path/to/project --package /path/to/package --mode STANDARD
```

Apply the reviewed plan using its exact ID:

```text
node /path/to/package/scripts/bootstrap-plan.mjs  --root /path/to/project --package /path/to/package  --mode STANDARD --apply --confirm <plan-id>
```

Use `LIGHT` for a lighter project entry point or `UNSET` to install AI-KIDO
without choosing a mode. After bootstrap, invoke the AI-KIDO initialization
command in your assistant to begin the project's Memory Bank.

## Update or remove

Use the runtime from the package version you want to install to preview an
update. Review the plan and resolve any listed choices before applying it with
`--apply --confirm <plan-id>`. A project without an AI-KIDO lock can be brought
under management with `--migrate`.

To remove AI-KIDO integration files while retaining project knowledge, preview
and confirm an uninstall with `scripts/update-plan.mjs --uninstall`. Project
knowledge remains in the project when an assistant plugin or workspace
integration is removed.
