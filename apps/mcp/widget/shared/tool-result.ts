// Reads the server's tool results into the shared contract (apps/mcp/src/shared/types.ts). Results cross a process and
// a host, so every field is checked before the widget trusts it; anything malformed reads as absent.
import type {
  FigureState,
  FigureStateResult,
  Localization,
  ShowMeta,
  ShowStructured,
} from "../../src/shared/types.js";
import { isRecord, type Rec } from "./read.js";

/** The part of a CallToolResult the widget reads. */
export interface ToolResultLike {
  readonly isError?: boolean | undefined;
  readonly structuredContent?: unknown;
  readonly _meta?: unknown;
}

const FIGURE_STATES: readonly FigureState[] = ["question", "predicted", "exploring"];
const isState = (v: unknown): v is FigureState => FIGURE_STATES.includes(v as FigureState);

/** True when the record names one saved figure version. */
export function isFigureRef(
  v: unknown,
): v is Rec & { project: string; figure: number; version: number } {
  return (
    isRecord(v) &&
    typeof v["project"] === "string" &&
    Number.isInteger(v["figure"]) &&
    Number.isInteger(v["version"])
  );
}

/**
 * The localization a result carries; a missing or malformed one reads as an empty locale, which the widget replaces with
 * the host's locale (`localizationOf`). Only string translations are kept. O(messages).
 */
export function localizationRead(v: unknown): Localization {
  if (!isRecord(v)) return { locale: "" };
  const locale = typeof v["locale"] === "string" ? v["locale"] : "";
  const raw = v["messages"];
  if (!isRecord(raw)) return { locale };
  const messages = Object.fromEntries(
    Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === "string"),
  );
  return { locale, messages };
}

/** The `set` of a result: only finite numbers survive; absent when none does. O(entries). */
function setRead(v: unknown): Pick<ShowMeta, "set"> {
  if (!isRecord(v)) return {};
  const set = Object.fromEntries(
    Object.entries(v).filter(
      (e): e is [string, number] => typeof e[1] === "number" && Number.isFinite(e[1]),
    ),
  );
  return Object.keys(set).length === 0 ? {} : { set };
}

/** The `focus` of a result: only strings survive; absent when none does. O(ids). */
function focusRead(v: unknown): Pick<ShowMeta, "focus"> {
  const focus = Array.isArray(v) ? v.filter((id): id is string => typeof id === "string") : [];
  return focus.length === 0 ? {} : { focus };
}

/** Widget metadata may sit at the top of `_meta` or under an `aporia` key, depending on the server. */
function metaRecord(result: ToolResultLike): Rec | undefined {
  const meta = result._meta;
  if (!isRecord(meta)) return undefined;
  const nested = meta["aporia"];
  return isRecord(nested) ? nested : meta;
}

/** `ShowMeta` from `_meta` (or from structuredContent for app-only tools that return it there). */
export function showMetaOf(result: ToolResultLike): ShowMeta | undefined {
  if (result.isError) return undefined;
  const candidates = [metaRecord(result), result.structuredContent].filter(isRecord);
  const found = candidates.find(
    (c) => isFigureRef(c) && c["spec"] !== undefined && isState(c["state"]),
  );
  if (!found) return undefined;
  const rest = Object.fromEntries(
    Object.entries(found).filter(([key]) => key !== "set" && key !== "focus" && key !== "rev"),
  );
  return {
    ...(rest as unknown as ShowMeta),
    ...setRead(found["set"]),
    ...focusRead(found["focus"]),
    trail: Array.isArray(found["trail"]) ? (found["trail"] as ShowMeta["trail"]) : [],
    added: Array.isArray(found["added"])
      ? (found["added"] as string[]).filter((s) => typeof s === "string")
      : [],
    display: found["display"] === "fullscreen" ? "fullscreen" : "inline",
    localization: localizationRead(found["localization"]),
    ...(Number.isInteger(found["rev"]) ? { rev: found["rev"] as number } : {}),
  };
}

/** `ShowStructured` from structuredContent; the model-visible summary. */
export function showStructuredOf(result: ToolResultLike): ShowStructured | undefined {
  const s = result.structuredContent;
  if (result.isError || !isFigureRef(s) || typeof s["title"] !== "string" || !isState(s["state"]))
    return undefined;
  return s as unknown as ShowStructured;
}

/** `figure_state` result: a ShowMeta plus the title and question. */
export function figureStateOf(result: ToolResultLike): FigureStateResult | undefined {
  const meta = showMetaOf(result);
  const s = isRecord(result.structuredContent)
    ? result.structuredContent
    : (metaRecord(result) ?? {});
  if (!meta) return undefined;
  const title = typeof s["title"] === "string" ? s["title"] : "";
  const question = typeof s["question"] === "string" ? { question: s["question"] } : {};
  const newer = Number.isInteger(s["newerVersion"])
    ? { newerVersion: s["newerVersion"] as number }
    : {};
  return { ...meta, title, ...question, ...newer };
}
