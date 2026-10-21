import { ContractError, asRecord } from "./types.js";

export interface OperationDef {
  readonly id: string;
  readonly method: string;
  readonly path: string;
  readonly tags: readonly string[];
  readonly summary: string;
  /** First 2xx status code the operation documents. */
  readonly successStatus: number;
}

const METHODS = ["get", "put", "post", "delete", "patch"] as const;

function segmentName(segment: string): string {
  const param = /^\{(.+)\}$/.exec(segment)?.[1];
  const raw = param === undefined ? segment : `by-${param}`;
  return raw
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

/** Deterministic fallback id: `post /threads/{threadId}/sessions` -> `postThreadsByThreadIdSessions`. */
export function deriveOperationId(method: string, path: string): string {
  return method + path.split("/").filter(Boolean).map(segmentName).join("");
}

function successStatus(operation: Readonly<Record<string, unknown>>, where: string): number {
  const codes = Object.keys(asRecord(operation["responses"], `${where} responses`))
    .filter((code) => code.startsWith("2") || code.startsWith("3"))
    .sort();
  const first = codes[0];
  if (first === undefined) throw new ContractError(`${where}: no 2xx or 3xx response documented`);
  return Number(first);
}

function operationOf(method: string, path: string, raw: unknown): OperationDef {
  const where = `${method.toUpperCase()} ${path}`;
  const op = asRecord(raw, where);
  const explicit = op["operationId"];
  return {
    id: typeof explicit === "string" ? explicit : deriveOperationId(method, path),
    method,
    path,
    tags: Array.isArray(op["tags"]) ? (op["tags"] as string[]) : [],
    summary: typeof op["summary"] === "string" ? op["summary"] : "",
    successStatus: successStatus(op, where),
  };
}

/** Lists every operation of an OpenAPI document, sorted by id. */
export function readOperations(doc: unknown): readonly OperationDef[] {
  const paths = asRecord(asRecord(doc, "openapi")["paths"], "paths");
  const all = Object.entries(paths).flatMap(([path, item]) => {
    const record = asRecord(item, path);
    return METHODS.filter((m) => m in record).map((m) => operationOf(m, path, record[m]));
  });
  const ids = all.map((op) => op.id);
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup !== undefined) throw new ContractError(`Duplicate operationId ${dup}`);
  return all.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Copy of the document with derived operationIds filled in, so openapi-typescript emits `operations`. */
export function withOperationIds(doc: unknown): unknown {
  const root = asRecord(doc, "openapi");
  const ops = new Map(readOperations(doc).map((op) => [`${op.method} ${op.path}`, op.id]));
  const paths = Object.fromEntries(
    Object.entries(asRecord(root["paths"], "paths")).map(([path, item]) => [
      path,
      Object.fromEntries(
        Object.entries(asRecord(item, path)).map(([key, value]) => {
          const id = ops.get(`${key} ${path}`);
          return [key, id === undefined ? value : { ...asRecord(value, path), operationId: id }];
        }),
      ),
    ]),
  );
  return { ...root, paths };
}
