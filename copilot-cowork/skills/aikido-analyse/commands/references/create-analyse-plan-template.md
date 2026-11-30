# Analysis plan generation reference

Read this reference only when generating a plan. The
[plans README](.aikido/hard_points/system/analyse/plans/README.md) and
[/analyse-project](.aikido/hard_points/commands/analyse-project.md) remain authoritative.

Generate the complete README-based Markdown template using the answers:

1. Title and metadata: version 1.0, current date, Type Analysis Plan, Nature
   category/subtype and numeric depth/name. **Overview** includes type-specific
   description and depth philosophy.
2. **Selection Criteria**: nature and description, depth, ideal context and
   differences from generic, lower- and higher-depth plans.
3. **Sources to Analyze**: source directories, extensions and exclusions;
   documentation files and priority sections; configuration files and key
   parameters; filtering criteria.
4. **AI-KIDO Agents to Activate**: mandatory `explore-code` phase with a
   specialized JSON prompt including focus, detail, exclusions and expected
   output; conditional `explore-all` phase and details; conditional
   `truth-evaluator` hierarchy strategy, `raci-delegator` mapping and
   `bank-populate` strategy; mandatory `validator` and strict rules.
5. **Extraction Strategy**: depth-specific detection algorithm, fenced regex
   patterns and heuristics; architecture, stack, domain and configuration
   metadata; detail, metrics, diagrams and estimated time.
6. **Complete Workflow**: fenced Mermaid execution phases and time breakdown
   with total. **Output Format**: fenced Markdown output example.
7. **Ideal Use Cases** and **References**: lower/higher and generic depth
   plans, agents used, `/analyse-project` and `.aikido/hard_points/ai-kido.md`.
   End with creation date and `/create-analyse-plan` attribution.

Prefill architectural C1 with users/actors, integrations, boundaries and
interactions; look for URLs, integration/API and actor/role terms; output a
context diagram, actor and external-system lists and main interfaces.
Technical backend focuses on endpoints, service logic, data access and
dependencies; search routes, services and queries; output endpoints/methods,
service diagram, data models and stack. Functional use cases focus on
scenarios, processes, business rules and workflows; search related terms and
validation/user flows; output actors, use cases, sequence diagrams, rules and
detailed workflows.
