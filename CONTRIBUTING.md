# Contributing to Aporia

Aporia is a plugin: an MCP server with MCP Apps widgets (`apps/mcp`) plus the scene engine (`packages/scene-runtime`). See `docs/decisions/001-aporia-como-plugin.md` and `docs/DESIGN.md`.

## Setup

1. Node ≥ 22, pnpm 10 (`corepack enable`, or `npm i -g pnpm@10`).
2. `pnpm install`
3. `pnpm contracts:build` — generates types from `contracts/` into `packages/core/generated`.
4. `pnpm dev` — builds the widget and starts the MCP server (Streamable HTTP). `pnpm --dir apps/mcp stdio` runs it over stdio; `pnpm --dir apps/mcp smoke` checks a running server.

## Rules that CI enforces

- Nothing that crosses a boundary is typed by hand: `contracts/` is the source of truth; `pnpm contracts:check` fails on drift.
- Max 500 lines per file (`pnpm lint:loc`), cyclomatic complexity ≤ 10, functions ≤ 60 lines, ≤ 4 params.
- `packages/core` imports nothing from the workspace; `packages/scene-runtime` imports only `core`; `packages/*` never import from `apps/*`.
- Every PR: lint, typecheck, unit tests, contract check green. Small PRs (≤ 400 lines of non-generated diff).
- Wall-clock budgets ("linear time") never run inside the parallel unit lane: assert an absolute bound with wide headroom that only an algorithmic regression can break.
- Commits: conventional (`feat:`, `fix:`, `contract:`, `adr:`, `chore:`). No attribution trailers.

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
