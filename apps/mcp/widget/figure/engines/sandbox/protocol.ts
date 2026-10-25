import type { CameraPose } from "../../../../src/shared/types.js";
// Messages between the figure shell and a sandboxed figure program. They travel over a private
// MessageChannel handed to the sandbox once; everything received is validated before use.

export type ThemeMode = "light" | "dark";

export interface PresentationChange {
  readonly id: string | undefined;
  readonly from?: string | undefined;
  readonly animate: boolean;
}
export interface SandboxInit {
  readonly assets?: Readonly<Record<string, string>>;
  readonly messages?: Readonly<Record<string, string>>;
  readonly selection?: readonly string[];
  readonly camera?: CameraPose;
  readonly presentation?: string;
  readonly locale?: string;
  readonly type: "init";
  readonly visible?: boolean;
  readonly params: Readonly<Record<string, number>>;
  readonly revealed: boolean;
  readonly reducedMotion: boolean;
  readonly size: { readonly width: number; readonly height: number };
  readonly theme: { readonly mode: ThemeMode; readonly tokens: Readonly<Record<string, string>> };
}

/** Shell → sandbox. */
export type ToSandbox =
  | SandboxInit
  | { readonly type: "presentation"; readonly change: PresentationChange }
  | { readonly type: "visibility"; readonly visible: boolean }
  | { readonly type: "dispose" }
  | { readonly type: "camera"; readonly pose: CameraPose }
  | { readonly type: "selection"; readonly ids: readonly string[] }
  | { readonly type: "focus"; readonly ids: readonly string[] }
  | { readonly type: "params"; readonly params: Readonly<Record<string, number>> }
  | { readonly type: "reveal" }
  | { readonly type: "theme"; readonly theme: SandboxInit["theme"] }
  | { readonly type: "size"; readonly size: SandboxInit["size"] };

export type ReadoutValue = string | number | boolean;

/** Sandbox → shell. */
export type FromSandbox =
  | { readonly type: "camera"; readonly pose: CameraPose }
  | { readonly type: "ready" }
  | { readonly type: "height"; readonly value: number }
  | { readonly type: "readout"; readonly key: string; readonly value: ReadoutValue }
  | {
      readonly type: "param";
      readonly key: string;
      readonly value: number;
      readonly settled: boolean;
    }
  | { readonly type: "select"; readonly id: string }
  | { readonly type: "error"; readonly message: string };

/** Message the shell posts to the iframe window to hand over the channel port. */
export const CONNECT = "aporia:connect";

/** Time the program has to call back `ready` after the channel opens. */
export const STARTUP_MS = 2000;

/** Largest program accepted. */
export const MAX_CODE_BYTES = 30 * 1024;

/** Shared ceiling for measured content and the figure shell's canvas. */
export const MAX_CONTENT_HEIGHT = 4000;

/** Longest readout key or string value kept; longer ones are cut. */
const MAX_TEXT = 200;

type Rec = Record<string, unknown>;
const isRecord = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const short = (v: unknown): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= MAX_TEXT;
const isValue = (v: unknown): v is ReadoutValue =>
  (typeof v === "number" && Number.isFinite(v)) ||
  typeof v === "boolean" ||
  (typeof v === "string" && v.length <= MAX_TEXT);

function cameraPose(value: unknown): CameraPose | undefined {
  if (!isRecord(value)) return undefined;
  const vector = (v: unknown): v is [number, number, number] =>
    Array.isArray(v) &&
    v.length === 3 &&
    v.every((n) => typeof n === "number" && Number.isFinite(n));
  return vector(value["position"]) && vector(value["target"])
    ? { position: value["position"], target: value["target"] }
    : undefined;
}

const READERS: Readonly<Record<FromSandbox["type"], (d: Rec) => FromSandbox | undefined>> = {
  camera: (d) => {
    const pose = cameraPose(d["pose"]);
    return pose ? { type: "camera", pose } : undefined;
  },
  ready: () => ({ type: "ready" }),
  height: (d) =>
    typeof d["value"] === "number" &&
    Number.isFinite(d["value"]) &&
    d["value"] >= 1 &&
    d["value"] <= MAX_CONTENT_HEIGHT
      ? { type: "height", value: d["value"] }
      : undefined,
  readout: (d) =>
    short(d["key"]) && isValue(d["value"])
      ? { type: "readout", key: d["key"], value: d["value"] }
      : undefined,
  param: (d) =>
    short(d["key"]) &&
    typeof d["value"] === "number" &&
    Number.isFinite(d["value"]) &&
    typeof d["settled"] === "boolean"
      ? { type: "param", key: d["key"], value: d["value"], settled: d["settled"] }
      : undefined,
  select: (d) => (short(d["id"]) ? { type: "select", id: d["id"] } : undefined),
  error: (d) => ({
    type: "error",
    message: typeof d["message"] === "string" ? d["message"].slice(0, MAX_TEXT) : "error",
  }),
};

/** A message from the sandbox, or undefined when it is not one the shell understands. */
export function readFromSandbox(data: unknown): FromSandbox | undefined {
  if (!isRecord(data) || typeof data["type"] !== "string" || !Object.hasOwn(READERS, data["type"]))
    return undefined;
  return READERS[data["type"] as FromSandbox["type"]](data);
}

/** Only finite numbers cross into the sandbox as params. */
export const cleanParams = (params: Readonly<Record<string, unknown>>): Record<string, number> =>
  Object.fromEntries(
    Object.entries(params).filter(
      (e): e is [string, number] => typeof e[1] === "number" && Number.isFinite(e[1]),
    ),
  );

/** Rejects programs the shell will not run: too large, or without a default export to call. */
export function codeProblem(code: string): string | undefined {
  if (new TextEncoder().encode(code).length > MAX_CODE_BYTES) return "code exceeds 30 kB";
  if (!/export\s+default\b/.test(code)) return "code has no default export";
  return undefined;
}
