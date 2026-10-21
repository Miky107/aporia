// Shapes come from the generated OpenAPI types (contracts/openapi.yaml -> packages/core/generated).
// This is a type-only import: it is erased at build time.
import type { components, operations } from "@aporia/core/generated";

export type ExportJob = components["schemas"]["ExportJob"];
export type Erasure = components["schemas"]["Erasure"];
export type ConsentState = components["schemas"]["ConsentState"];
export type ErasureRequest =
  operations["postMeErase"]["requestBody"]["content"]["application/json"];
export type ConsentUpdate =
  operations["putMeConsents"]["requestBody"]["content"]["application/json"];
export type ExportList = components["schemas"]["ExportList"];
export type ErasureList = components["schemas"]["ErasureList"];
export type ConsentList = components["schemas"]["ConsentList"];
