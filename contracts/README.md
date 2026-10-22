# contracts/ — source of truth for the scene catalog

| File                                                                              | What                                                                                    | Consumers                                     |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------- |
| `schemas/scene-spec.schema.yaml`                                                  | Declarative figure composed from catalog primitives                                     | core `validateScene`, scene-runtime, apps/mcp |
| `schemas/primitives/*.yaml`                                                       | Scene primitive catalog, one primitive per file, with `_catalog.yaml` composition rules | core, scene-runtime                           |
| `schemas/expression.yaml`                                                         | Expression language: allowed functions, units, limits                                   | core expressions, scene-runtime               |
| `schemas/interaction.schema.yaml`, `layout.schema.yaml`, `simulation.schema.yaml` | Scene v2 parts                                                                          | scene-runtime                                 |
| `schemas/claim.schema.yaml`, `citation.schema.yaml`, `grounding.schema.yaml`      | Checkable claims of a figure and the passages they cite                                 | core `validateScene`, scene-runtime           |
| `schemas/scene-template.schema.yaml`, `templates/*.yaml`                          | Parametric scene templates                                                              | core `templates`                              |
| `scenes-fixtures/`                                                                | Verified scene specs used as test fixtures (not generated)                              | scene-runtime tests                           |

Rules: `pnpm contracts:build` generates `packages/core/generated`; `pnpm contracts:check` fails in CI if it drifts or an example is invalid. Identifiers are in English. Every public property has a `description`. Every schema has at least one `examples:` entry.

A breaking change to a primitive is a new primitive with a suffix, never an edit. A new primitive needs its YAML here (listed in `_catalog.yaml`) and an implementation in `packages/scene-runtime/src/primitives/<name>/`.
