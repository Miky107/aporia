import openapiTS, { astToString } from "openapi-typescript";
import { exportConst } from "../emit/literal.js";
import { bundleOpenApi } from "../schema/bundle.js";
import { loadDomainSchemas } from "../schema/domain.js";
import { readOperations, withOperationIds } from "../schema/openapi.js";
import type { OpenAPI3 } from "openapi-typescript";
import type { Generator } from "./types.js";

const OPERATION_TYPES = `export type HttpMethod = "get" | "put" | "post" | "delete" | "patch";

export interface OperationInfo {
  readonly method: HttpMethod;
  /** OpenAPI path template, e.g. \`/threads/{threadId}/sessions\`. */
  readonly path: string;
  readonly tags: readonly string[];
  readonly summary: string;
  /** First documented 2xx status. */
  readonly successStatus: number;
}
`;

export const openapiGenerator: Generator = {
  file: "openapi.ts",
  generate: async (ctx) => {
    const doc = ctx.load("openapi.yaml");
    const bundled = bundleOpenApi(withOperationIds(doc), loadDomainSchemas(ctx)) as OpenAPI3;
    const types = astToString(await openapiTS(bundled));
    const ops = readOperations(doc);
    const ids = ops.map((op) => JSON.stringify(op.id)).join(" | ");
    const table = Object.fromEntries(
      ops.map(({ id, method, path, tags, summary, successStatus }) => [id, { method, path, tags, summary, successStatus }]),
    );
    return [
      types.replace(/^\s+/, ""),
      OPERATION_TYPES,
      `export type OperationId = ${ids};\n`,
      "/** Every HTTP operation by id (operationId, or one derived from method + path), for declarative route registration. */",
      exportConst("OPERATIONS", "Readonly<Record<OperationId, OperationInfo>>", table),
    ].join("\n");
  },
};
