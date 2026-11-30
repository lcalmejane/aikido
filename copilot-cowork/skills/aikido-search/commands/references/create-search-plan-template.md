# Search plan generation reference

Read this reference only when generating a plan. The
[plans README](.aikido/hard_points/system/search/plans/README.md) and
[explore-code](.aikido/hard_points/agents/agent-aikido-explore-code.md) remain authoritative.

Generate a complete Markdown plan, with current date, version 1.0, Type Search
Plan and language. Follow the README template and include:

1. **Overview**: technology and specificity description.
2. **File Patterns**: priority extensions, configuration/dependency files,
   standard and additional exclusions. Respect `.gitignore`; exclude
   `node_modules/`, `vendor/`, `dist/`, `build/`, `out/`, `target/`, `.git/`,
   `.svn/`, and binary, image and archive formats.
3. **Search Method**: selected method; discovery first, selecting roots under
   [scope-first](.aikido/hard_points/system/search/scope-first.md), then scoped keyword
   search with line numbers and context. Report inaccessible paths. Use Kimono
   or RTK only when available and permitted; never silently widen roots.
4. **Search Patterns**: imports/dependencies, declarations, methods/functions
   and technology-specific keywords. Include regex examples appropriate to the
   actual language.
5. **Extension Strategy**: import resolution logic, identifying incomplete
   parts as TODOs rather than asserting resolution works.
6. **Output Format and Context Extraction**: a fenced Markdown code-index
   example with query, framework, file count and path; classes with line
   ranges, inheritance, interfaces and methods; interfaces, typed function
   signatures and dependencies with lines. Specify class properties, function
   parameters and return types and technology-specific metadata.
7. **Performance Optimization and Usage Example**: scoped examples for
   keyword, class and import searches, per-file statistics, discovery, context
   extraction and formatting. Refer to selected roots, not an assumed global
   root. End with creation date and `/create-search-plan` attribution.

Pre-fill Python from requirements.txt, setup.py and pyproject.toml: imports,
classes, functions, decorators, dotted modules ending in `.py`. For Java use
Maven/Gradle, imports, classes, interfaces, enums, methods and package paths
ending in `.java`. For Go use go.mod/go.sum, packages, imports, structs,
interfaces, functions, variables and constants; resolve against actual module
layout. For Rust use Cargo, use/mod, public structs, traits, enums, functions
and actual crate/module declarations. For Ruby use Gemfile/Gemfile.lock,
require/require_relative, classes, modules, methods, mixins and attributes,
resolving against actual paths. Example paths are illustrations, not evidence.
C#, Kotlin and Swift require user customization of patterns.
