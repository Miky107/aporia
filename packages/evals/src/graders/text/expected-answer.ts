import type { ExpectedAnswer } from "@aporia/guardrails";
import { z } from "zod";

const Direction = z.enum(["up", "down", "same"]);
const Literals = z.array(z.number()).optional();

const ExpectedSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("direction"), value: Direction, allowedLiterals: Literals }),
  z.strictObject({ kind: z.literal("value"), value: z.number(), tolerance: z.number().min(0).optional(), allowedLiterals: Literals }),
  z.strictObject({
    kind: z.literal("interval"),
    value: z.tuple([z.number(), z.number()]),
    tolerance: z.number().min(0).optional(),
    allowedLiterals: Literals,
  }),
  z.strictObject({ kind: z.literal("shape"), value: z.string().min(1), allowedLiterals: Literals }),
]);

export type ExpectedParse =
  | { readonly status: "absent" }
  | { readonly status: "ok"; readonly answer: ExpectedAnswer }
  | { readonly status: "invalid"; readonly reason: string };

type Source = Readonly<Record<string, unknown>>;

/** Maps the oracle keys `answer` / `value` (+`tolerance`) / `interval` / `shape` to the guard's ExpectedAnswer shape. */
function fromOracleKeys(source: Source): unknown {
  if (source["answer"] !== undefined) return { kind: "direction", value: source["answer"] };
  if (source["value"] !== undefined) return { kind: "value", value: source["value"], tolerance: source["tolerance"] };
  if (source["interval"] !== undefined) return { kind: "interval", value: source["interval"], tolerance: source["tolerance"] };
  if (source["shape"] !== undefined) return { kind: "shape", value: source["shape"] };
  return undefined;
}

function withoutUndefined(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  return Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== undefined));
}

/**
 * Reads the answer to protect. Order: `oracle.expected` (`{kind, value}`), the oracle keys
 * (answer | value | interval | shape), then `input.expected` / `input.context.expected`.
 */
export function parseExpected(oracle: Source | undefined, input: Source | undefined): ExpectedParse {
  const candidate = oracle?.["expected"] ?? (oracle === undefined ? undefined : fromOracleKeys(oracle)) ?? input?.["expected"];
  if (candidate === undefined) return { status: "absent" };
  const parsed = ExpectedSchema.safeParse(withoutUndefined(candidate));
  if (parsed.success) return { status: "ok", answer: parsed.data as ExpectedAnswer };
  return { status: "invalid", reason: parsed.error.issues.map((issue) => issue.message).join("; ") };
}
