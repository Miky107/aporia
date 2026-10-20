import { equalNormalized, normalizeText } from "./equality";
import type { Check } from "./checks";
import type { PathRead } from "./path";

/** Returns a failure reason, or undefined when the operator holds. */
type Operator = (arg: unknown, read: PathRead) => string | undefined;

const NUMBER_NEEDED = "needs a number";

/** The value a path holds; a missing path reads as null so `in: [x, null]` and `eq: null` accept absence. */
function valueOf(read: PathRead): unknown {
  return read.found ? read.value : null;
}

function numeric(accept: (value: number, bound: number) => boolean): Operator {
  return (bound, read) => {
    if (typeof bound !== "number") {
      return NUMBER_NEEDED;
    }
    return typeof read.value === "number" && read.found && accept(read.value, bound) ? undefined : fail(read);
  };
}

function fail(read: PathRead): string {
  return `got ${read.found ? JSON.stringify(read.value) : "nothing"}`;
}

function holds(ok: boolean, read: PathRead): string | undefined {
  return ok ? undefined : fail(read);
}

function needles(arg: unknown): string[] | undefined {
  const list = Array.isArray(arg) ? arg : [arg];
  return list.every((item) => typeof item === "string" && item.length > 0) ? (list as string[]) : undefined;
}

/** Whether a string contains the needle, or an array holds it as a member (normalized comparison). */
function includes(value: unknown, needle: string): boolean {
  if (typeof value === "string") {
    return normalizeText(value).includes(normalizeText(needle));
  }
  return Array.isArray(value) && value.some((member) => equalNormalized(member, needle));
}

const contains: Operator = (arg, read) => {
  const list = needles(arg);
  if (list === undefined) {
    return "needs a string or a list of strings";
  }
  return holds(read.found && list.every((needle) => includes(read.value, needle)), read);
};

const notContains: Operator = (arg, read) => {
  const list = needles(arg);
  if (list === undefined) {
    return "needs a string or a list of strings";
  }
  return holds(!read.found || !list.some((needle) => includes(read.value, needle)), read);
};

/** JS has no inline flags: a leading `(?i)` is turned into the `i` flag. */
function toRegExp(source: string): RegExp {
  return source.startsWith("(?i)") ? new RegExp(source.slice(4), "i") : new RegExp(source);
}

const matches: Operator = (arg, read) => {
  if (typeof arg !== "string") {
    return "needs a regex string";
  }
  try {
    return holds(read.found && typeof read.value === "string" && toRegExp(arg).test(read.value), read);
  } catch {
    return "has an invalid regex";
  }
};

const isMissing = (read: PathRead): boolean => !read.found || read.value === undefined || read.value === null;

const absent: Operator = (arg, read) => {
  if (typeof arg !== "boolean") {
    return "needs true or false";
  }
  return holds(isMissing(read) === arg, read);
};

const memberOf: Operator = (arg, read) =>
  Array.isArray(arg) ? holds(arg.some((item) => equalNormalized(valueOf(read), item)), read) : "needs a list";

const notMemberOf: Operator = (arg, read) =>
  Array.isArray(arg) ? holds(!arg.some((item) => equalNormalized(valueOf(read), item)), read) : "needs a list";

const gte = numeric((value, bound) => value >= bound);
const lte = numeric((value, bound) => value <= bound);

/** Operators of an `expect` entry. `min` and `max` are deprecated inclusive aliases of `gte` and `lte`. */
export const OPERATORS = {
  lt: numeric((value, bound) => value < bound),
  lte,
  gt: numeric((value, bound) => value > bound),
  gte,
  eq: (arg, read) => holds(read.found ? equalNormalized(read.value, arg) : arg === null, read),
  in: memberOf,
  notIn: notMemberOf,
  absent,
  matches,
  contains,
  notContains,
  min: gte,
  max: lte,
} as const satisfies Readonly<Record<string, Operator>>;

export type OperatorKey = keyof typeof OPERATORS;

export const OPERATOR_KEYS: readonly string[] = Object.keys(OPERATORS);

/** Deprecated operator -> its replacement. */
export const DEPRECATED_OPERATORS: Readonly<Record<string, string>> = { max: "lte", min: "gte" };

export function isOperatorKey(key: string): key is OperatorKey {
  return Object.hasOwn(OPERATORS, key);
}

/** A plain object with at least one operator key (mixed with unknown keys it is still an operator object, but invalid). */
export function isOperatorObject(spec: unknown): spec is Record<string, unknown> {
  return (
    typeof spec === "object" && spec !== null && !Array.isArray(spec) && Object.keys(spec).some(isOperatorKey)
  );
}

/** Applies each operator of the spec to the value read from the output. */
export function operatorChecks(path: string, spec: Readonly<Record<string, unknown>>, read: PathRead): Check[] {
  const unknown = Object.keys(spec).filter((key) => !isOperatorKey(key));
  if (unknown.length > 0) {
    const allowed = OPERATOR_KEYS.join(", ");
    return [{ ok: false, label: `${path} has invalid expectation: unknown operator(s) ${unknown.join(", ")} (allowed: ${allowed})` }];
  }
  return Object.entries(spec).map(([key, arg]) => {
    const reason = isOperatorKey(key) ? OPERATORS[key](arg, read) : undefined;
    return { ok: reason === undefined, label: `${path} ${key} ${JSON.stringify(arg)} failed: ${reason ?? ""}` };
  });
}
