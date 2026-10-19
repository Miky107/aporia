# contracts/ — fuente de verdad de todo lo que cruza una frontera (ADR-019)

| Archivo | Qué | Consumidores |
|---|---|---|
| `openapi.yaml` | HTTP del API | web, companion, MCP Apps, docs |
| `asyncapi.yaml` | Eventos SSE y mensajes Companion | web, companion, scene-runtime, replay |
| `schemas/*.schema.yaml` | Tipos de dominio (JSON Schema 2020-12) | TS/Zod, Pydantic, structured output del LLM |
| `schemas/primitives/*.yaml` | Catálogo de primitivas de escena, una por archivo, con `_catalog.yaml` de reglas de composición (R-05 §2, §6) | scene-runtime, compose.scene, evals L0 |
| `schemas/expression.yaml` | Lenguaje de expresiones: funciones permitidas, unidades, límites (R-05 §3) | scene-runtime, verificador, compose.scene |
| `templates/*.yaml` | Plantillas de composición con huecos `{{…}}` por `model.kind` (R-05 §5, ADR-028) | compose.scene, degradación, SPEC-17 |
| `policies.yaml` | Políticas del Discovery Engine, en orden | discovery, evals L2 |
| `prompts/*.yaml` | Tareas de IA (ADR-020) | model-runtime, evals L1 |
| `models.yaml` | Registro de modelos (SPEC-12) | model-runtime |
| `evals/**/*.yaml` | Casos de evaluación (ADR-021) | packages/evals |
| `metrics.yaml` | Definición de métricas de aprendizaje (ADR-026) | job metrics.compute |

Reglas: `pnpm contracts:build` genera `packages/core/generated` y `workers/common/generated`; `pnpm contracts:check` falla en CI si hay deriva. Identificadores en inglés (ADR-029 §2). Toda propiedad pública lleva `description`. Todo schema lleva al menos un `examples:`.


Catálogo de primitivas: una primitiva nueva entra con RFC en `docs/rfc/`, su YAML aquí, implementación en `packages/scene-runtime/primitives/<name>/`, evals L0/L1 y dos revisores; nace `status: experimental` y pasa a `stable` tras un ciclo (R-05 §6). Un cambio incompatible es una primitiva nueva con sufijo, nunca una edición.
