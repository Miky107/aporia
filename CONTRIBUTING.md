# Contributing to Aporia

Aporia is a plugin: an MCP server with MCP Apps widgets (`apps/mcp`) plus the scene engine (`packages/scene-runtime`). See [the MCP application guide](apps/mcp/README.md) and [the contracts guide](contracts/README.md).

## Setup

1. Node ≥ 22, pnpm 10 (`corepack enable`, or `npm i -g pnpm@10`).
2. `pnpm install`
3. `pnpm contracts:build` — generates types from `contracts/` into `packages/core/generated`.
4. `pnpm build` — builds the packages, server, widget and generated instructions.
5. `pnpm --dir apps/mcp dev:host` — opens the local figure test host. `pnpm dev` runs the source server with stdio by default. `pnpm --dir apps/mcp smoke` launches isolated stdio and HTTP checks.

## Rules that CI enforces

- Nothing that crosses a boundary is typed by hand: `contracts/` is the source of truth; `pnpm contracts:check` fails on drift.
- Max 500 lines per file (`pnpm lint:loc`), cyclomatic complexity ≤ 10, functions ≤ 60 lines, ≤ 4 params.
- `packages/core` imports nothing from the workspace; `packages/scene-runtime` imports only `core`; `packages/*` never import from `apps/*`.
- Every PR: lint, typecheck, unit tests, contract check green. Small PRs (≤ 400 lines of non-generated diff).
- Wall-clock budgets ("linear time") never run inside the parallel unit lane: assert an absolute bound with wide headroom that only an algorithmic regression can break.
- Commits: conventional (`feat:`, `fix:`, `contract:`, `adr:`, `chore:`). No attribution trailers.

## Language and scope

Write code, identifiers, comments, documentation and shared examples in English.
Reader-facing content follows the user's language. Other languages belong in
translation catalogs and explicit localization test data, not a default teaching
persona. Keep general guidance independent of personal projects, chat histories
and niche workflows. Use generic synthetic examples for compatibility tests.
Retain meaningful language-support tests without turning their topic into a
product default.

## Design rules (reviewed by humans)

SOLID; declarative over imperative; single responsibility per module; one concern per folder; helpers extracted rather than nested conditionals; dependency injection at the edges, pure functions in the middle.

## Layout

```
apps/mcp                    MCP server, MCP Apps widgets, playbooks and scripts
packages/scene-runtime      scene truth model, validation, interactions, simulation, 2D renderers
packages/core               expression language, model checks, SceneSpec rules, templates (no deps on workspace)
packages/contracts-codegen  YAML → TS/Zod generators, drift check
contracts/                  scene catalog: scene-spec, primitives, expression, interaction, layout,
                            simulation, claim, citation, templates; scenes-fixtures/ for tests
```

The previous platform (web, API, desktop, database, model runtime, evals) lives in the git tag `legacy-platform-2026-10-21`.

For changes to teaching, authoring or continuity, also follow the
[conversation acceptance procedure](apps/mcp/evals/conversations.md). The real MCP
integration tests run in CI; model behavior and rendered craft require actual
transcript and host evidence. Keep exploratory runs in temporary stores, outside
Git and existing user projects.
