# Rules for every implementation task (owner mandate, ADR-033)

Code quality, non-negotiable:

- SOLID. Single responsibility per module and per function. Clean separation of concerns.
- Declarative over imperative: data tables, lookup maps, pure functions and composition instead of long if/else or switch chains and mutable loops.
- Max 500 lines per file (CI fails otherwise: `node tools/check-loc.mjs`). Cyclomatic complexity ≤ 10, functions ≤ 60 lines, ≤ 4 params (ESLint).
- Correct use of subfolders: one concern per folder (`domain/`, `ports/`, `adapters/`, `http/`, `render/`, etc.). Extract helpers; no nested conditionals deeper than 3.
- Minimal cognitive complexity: readable names, small modules, no clever tricks.
- TypeScript strict (root `tsconfig.base.json`), ESM only, `import type` for types. No `any`.
- Tests with Vitest beside the code (`*.test.ts`) for every public function; aim ≥ 80 % coverage of your package.
- Hand-written code never duplicates a type that exists in `contracts/`. Boundary types come from `packages/core/generated` (produced by `pnpm contracts:build`). If generated code is not available yet, define a minimal local interface in `ports/` that mirrors the contract and mark it `// TODO(contracts): replace with generated`.

Repo conventions:

- Work ONLY inside the folder assigned to you. Do not edit root files (package.json, turbo.json, eslint.config.js, tsconfig.base.json, CI). If you need a root change, write it in your final report instead.
- Your package.json: `"name": "@aporia/<folder>"`, `"type": "module"`, scripts `build`, `test`, `lint` (`eslint .`), `typecheck` (`tsc --noEmit`). Extend `../../tsconfig.base.json`.
- Add dependencies to your own package.json and run `pnpm install` from the repo root. Keep dependencies minimal and well known.
- Do NOT run `git commit`. Do not add attribution trailers anywhere.
- Code, identifiers, comments, documentation and shared examples are English. Reader-facing content follows the user's language; other languages belong in localization catalogs and explicit localization test data. Keep personal projects and niche conversation examples out of general product guidance.
- Before you finish: `pnpm --filter @aporia/<folder> typecheck && pnpm --filter @aporia/<folder> test && pnpm --filter @aporia/<folder> lint && node tools/check-loc.mjs` must pass. Report the exact output.
- Final report: files created, public API of the package, what is stubbed, root changes you need, and any contract ambiguity you found in `contracts/`.
