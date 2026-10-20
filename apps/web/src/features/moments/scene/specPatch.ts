// RFC 6902 JSON-Patch over a SceneSpec (contracts/asyncapi.yaml, moment.patch). Pure and immutable:
// untouched branches keep their identity. Supports add, replace, remove, move, copy.

export interface JsonPatchOp {
  readonly op?: unknown;
  readonly path?: unknown;
  readonly from?: unknown;
  readonly value?: unknown;
}

export class SpecPatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SpecPatchError";
  }
}

type Container = Record<string, unknown> | unknown[];

const isRecord = (node: unknown): node is Record<string, unknown> =>
  typeof node === "object" && node !== null && !Array.isArray(node);

export function parsePointer(pointer: unknown): string[] {
  if (typeof pointer !== "string" || (pointer !== "" && !pointer.startsWith("/"))) {
    throw new SpecPatchError("invalid JSON pointer");
  }
  return pointer === "" ? [] : pointer.slice(1).split("/").map(unescapeToken);
}

const unescapeToken = (token: string): string => token.replaceAll("~1", "/").replaceAll("~0", "~");

function arrayIndex(key: string, length: number, allowEnd: boolean): number {
  if (allowEnd && key === "-") {
    return length;
  }
  const index = Number(key);
  const limit = allowEnd ? length : length - 1;
  if (!Number.isInteger(index) || index < 0 || index > limit) {
    throw new SpecPatchError(`array index out of range: ${key}`);
  }
  return index;
}

function childOf(node: unknown, key: string): unknown {
  if (Array.isArray(node)) {
    return asItems(node)[arrayIndex(key, node.length, false)];
  }
  if (isRecord(node) && Object.hasOwn(node, key)) {
    return node[key];
  }
  throw new SpecPatchError(`missing path segment: ${key}`);
}

const asItems = (node: unknown[]): readonly unknown[] => node;

function withChild(node: unknown, key: string, child: unknown): Container {
  if (Array.isArray(node)) {
    return asItems(node).with(arrayIndex(key, node.length, false), child);
  }
  if (isRecord(node)) {
    return { ...node, [key]: child };
  }
  throw new SpecPatchError(`cannot set ${key} on a scalar`);
}

function insertChild(node: unknown, key: string, child: unknown): Container {
  if (Array.isArray(node)) {
    return asItems(node).toSpliced(arrayIndex(key, node.length, true), 0, child);
  }
  return withChild(node, key, child);
}

function removeChild(node: unknown, key: string): Container {
  childOf(node, key);
  if (Array.isArray(node)) {
    return asItems(node).toSpliced(arrayIndex(key, node.length, false), 1);
  }
  return Object.fromEntries(Object.entries(node as Record<string, unknown>).filter(([name]) => name !== key));
}

type Leaf = (parent: unknown, key: string) => unknown;

function editAt(root: unknown, tokens: readonly string[], leaf: Leaf): unknown {
  const [head, ...rest] = tokens;
  if (head === undefined) {
    throw new SpecPatchError("empty path");
  }
  if (rest.length === 0) {
    return leaf(root, head);
  }
  return withChild(root, head, editAt(childOf(root, head), rest, leaf));
}

function valueAt(root: unknown, tokens: readonly string[]): unknown {
  return tokens.reduce<unknown>((node, key) => childOf(node, key), root);
}

/** Root-level ops (`path: ""`) swap the whole document. */
function setAt(root: unknown, path: string, value: unknown, leaf: Leaf): unknown {
  const tokens = parsePointer(path);
  return tokens.length === 0 ? value : editAt(root, tokens, leaf);
}

function applyOne(spec: unknown, operation: JsonPatchOp): unknown {
  const { op, path } = operation;
  switch (op) {
    case "add":
      return setAt(spec, path as string, operation.value, (parent, key) =>
        insertChild(parent, key, operation.value),
      );
    case "replace":
      return setAt(spec, path as string, operation.value, (parent, key) => {
        childOf(parent, key);
        return withChild(parent, key, operation.value);
      });
    case "remove":
      return editAt(spec, parsePointer(path), removeChild);
    case "copy":
      return applyOne(spec, { op: "add", path, value: valueAt(spec, parsePointer(operation.from)) });
    case "move": {
      const value = valueAt(spec, parsePointer(operation.from));
      const removed = editAt(spec, parsePointer(operation.from), removeChild);
      return applyOne(removed, { op: "add", path, value });
    }
    default:
      throw new SpecPatchError(`unsupported op: ${String(op)}`);
  }
}

/** Applies the ops in order. Throws SpecPatchError on the first invalid op; the input is never mutated. */
export function applySpecPatch(spec: unknown, ops: readonly JsonPatchOp[]): unknown {
  return ops.reduce<unknown>(applyOne, spec);
}
