# contracts/ — source of truth for everything that crosses a boundary (ADR-019)

| File | What | Consumers |
|---|---|---|
| `openapi.yaml` | HTTP API | web, companion, MCP Apps, docs |
| `asyncapi.yaml` | SSE events and Companion messages | web, companion, scene-runtime, replay |
| `schemas/*.schema.yaml` | Domain types (JSON Schema 2020-12) | TS/Zod, Pydantic, LLM structured output |
| `schemas/primitives/*.yaml` | Scene primitive catalog, one primitive per file, with `_catalog.yaml` composition rules (R-05 §2, §6) | scene-runtime, compose.scene, evals L0 |
| `schemas/expression.yaml` | Expression language: allowed functions, units, limits (R-05 §3) | scene-runtime, verifier, compose.scene |
| `policies.yaml` | Discovery Engine policies, in order | discovery, evals L2 |
| `prompts/*.yaml` | AI tasks (ADR-020) | model-runtime, evals L1 |
| `prompts/blocks.yaml` | Per-task context blocks: source, token budget, priority, freshness, and the tasks that receive them (R-07 §4); schema in `schemas/context-blocks.schema.yaml` | tutor (context assembler), evals L1 |
| `graph/*.yaml` | Knowledge graph: node and edge types, endpoint rules, and acyclicity (R-10) | core `validateEdge`, db, discovery |
| `lexicons/*.yaml` | Per-language lexicons (verdicts, filler phrases, leaks) for graders and guardrails | guardrails, evals graders |
| `prompts/includes/domains/*.yaml` | Domain fragments by `epistemicType`, included via `includes:` | model-runtime, evals L1 |
| `schemas/fact-pack.schema.yaml`, `fact.schema.yaml`, `claim.schema.yaml`, `citation.schema.yaml` | Curated facts, claims, and citations for a figure, with grounding (R-11) | ingest, compose.scene, core `validateScene` |
| `models.yaml` | Model registry (SPEC-12) | model-runtime |
| `evals/**/*.yaml` | Evaluation cases (ADR-021) | packages/evals |
| `metrics.yaml` | Learning metric definitions (ADR-026) | job metrics.compute |

Rules: `pnpm contracts:build` generates `packages/core/generated` and `workers/common/generated`; `pnpm contracts:check` fails in CI if they drift. Identifiers are in English (ADR-029 §2). Every public property has a `description`. Every schema has at least one `examples:` entry.


Primitive catalog: a new primitive enters through an RFC in `docs/rfc/`, its YAML here, an implementation in `packages/scene-runtime/primitives/<name>/`, L0/L1 evals, and two reviewers. It is born `status: experimental` and moves to `stable` after one cycle (R-05 §6). A breaking change is a new primitive with a suffix, never an edit.
