# AI‑KIDO Personas

This directory describes the different AI-KIDO technical agents usable in prompts. Add Markdown files here detailing each role and their responsibilities.

## AI-KIDO Technical Agents

### 🤖 Orchestration Agents

- [`agent-aikido-orchestrator.md`](agent-aikido-orchestrator.md) - **Conditional Runtime Coordinator** - Copilot only, without another general orchestrator; [system skill](../system/orchestrator/SKILL.md)
- [`agent-aikido-bank-populate.md`](agent-aikido-bank-populate.md) - **Memory Bank Automatic Populator** - Orchestrates automatic creation of missing or invalid documents by collecting information from code/context and delegating to experts
- [`agent-aikido-card-lead.md`](agent-aikido-card-lead.md) - **Card Lead** - Leads one Task Store card with few tools and a short brief, and looks in the conversation for what it lacks

### 🔍 Exploration and Analysis Agents

- [`agent-aikido-explore-bank.md`](agent-aikido-explore-bank.md) - **Memory Bank Explorer** - Intelligent search and extraction of information from `/.aikido/gen/`
- [`agent-aikido-truth-evaluator.md`](agent-aikido-truth-evaluator.md) - **Truth Source Evaluator** - Determines which sources are authoritative based on the scenario
- [`agent-aikido-raci-delegator.md`](agent-aikido-raci-delegator.md) - **RACI Classifier** - Classifies and routes documents to correct locations according to the RACI matrix

### 🛠️ Refactoring Agents

- [`agent-aikido-refactoring.md`](agent-aikido-refactoring.md) - **Deterministic Refactoring** - Compares routes (existing tool, Node engine, temporary script outside Git, direct edit), works in wide batches and returns short ok/failure reports; skill: [`refactoring`](../system/refactoring/SKILL.md)

### ✅ Validation and Compliance Agents

- [`agent-aikido-validator.md`](agent-aikido-validator.md) - **AI-KIDO Compliance Validator** - Validates files against the 18 AI-KIDO rules and generates compliance reports with detailed resolution plans

### 🔀 Merge and Transformation Agents

- [`agent-aikido-fusion.md`](agent-aikido-fusion.md) - **Intelligent Merger** - Intelligent file merge / fusion during AI-KIDO updates, preserving project context while adopting new formalism
