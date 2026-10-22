import { evalTextExpr, parseTextExpr, textBranches } from "@aporia/core";
import { asNumber, asString, type Props } from "../../props/read.js";
import { columnNeed, fitsColumn } from "../assembly/callouts.js";
import { recordsOf } from "../shared/records.js";
import type { RenderCtx } from "../types.js";

/** One numbered callout as written, its target split into the primitive and the piece inside it. */
export interface CalloutRef {
  readonly n: number;
  readonly target: string;
  /** Id of the primitive the callout points at. */
  readonly owner: string;
  /** The piece inside it (anchor, part, link, span, line, row, object); empty for the whole primitive. */
  readonly piece: string;
  readonly label: string;
  readonly sub: string;
  readonly state: string | undefined;
  readonly reveal: boolean;
}

/** O(items) The items of one callouts primitive, in the order written. */
export function itemsOf(props: Props): CalloutRef[] {
  return recordsOf(props["items"]).map((item) => {
    const target = asString(item["target"], "");
    const dot = target.indexOf(".");
    const state = item["state"];
    return {
      n: asNumber(item["n"], 0),
      target,
      owner: dot < 0 ? target : target.slice(0, dot),
      piece: dot < 0 ? "" : target.slice(dot + 1),
      label: asString(item["label"], ""),
      sub: asString(item["sub"], ""),
      state: typeof state === "string" && state.trim() !== "" ? state : undefined,
      reveal: item["reveal"] === true,
    };
  });
}

/** O(primitives x items) Every callout of the scene that points at the primitive `id`. */
export const calloutsAt = (primitives: readonly Props[], id: string): CalloutRef[] =>
  primitives
    .filter((p) => p["type"] === "callouts")
    .flatMap((p) => itemsOf(p).filter((it) => it.owner === id));

const joined = (label: string, state: string): string =>
  state === "" ? label : `${label}: ${state}`;

/** O(branches) Every label an item may show; a column sized for all of them never resizes when the state changes. */
export function textsOf(item: CalloutRef): string[] {
  const states = item.state === undefined ? [""] : textBranches(parseTextExpr(item.state));
  return states.map((s) => joined(item.label, s));
}

/** O(1) The quieter sub of each item that has one. */
const subsOf = (items: readonly CalloutRef[]): string[] =>
  items.flatMap((it) => (it.sub === "" ? [] : [it.sub]));

/** The text an item shows now, and whether it follows the params (hosts list it as a state readout). */
export interface CalloutText {
  readonly text: string;
  readonly readout: boolean;
}

/** O(branches) The label with its state at the params; a `reveal` state stays out until the answer. */
export function textNow(
  item: CalloutRef,
  answered: boolean,
  ctx: Pick<RenderCtx, "evalExpr">,
): CalloutText {
  if (item.state === undefined || (item.reveal && !answered))
    return { text: item.label, readout: false };
  const expr = parseTextExpr(item.state);
  return {
    text: joined(
      item.label,
      evalTextExpr(expr, (source) => ctx.evalExpr(source)),
    ),
    readout: expr.kind === "cond",
  };
}

/** O(items x branches) Pixel width of a column holding these callouts, for every text they may show. */
export const needOf = (items: readonly CalloutRef[]): number =>
  columnNeed(items.flatMap(textsOf), subsOf(items));

/** Space between a primitive and the callout column it leaves free on its right. */
export const COLUMN_GAP = 8;
/** Share of the width a right column may take: the plot or block keeps about two thirds. */
const GUTTER_SHARE = 0.32;
/** Share a column may grow to when its callouts would be cut at GUTTER_SHARE (many long subs in a short canvas). */
const WIDE_SHARE = 0.4;

/** O(items) The longest label and the sub of each item, for the fit test. */
const fitTexts = (items: readonly CalloutRef[]): { label: string; sub: string }[] =>
  items.map((it) => ({
    label: textsOf(it).reduce((a, b) => (b.length > a.length ? b : a), ""),
    sub: it.sub,
  }));

/**
 * O(items x branches) Pixels a right column for these callouts takes, gap included: what they ask, at most a third of
 * `width`, or up to WIDE_SHARE when at a third they would not stack whole in `height`; 0 for none.
 */
export function gutterFor(items: readonly CalloutRef[], width: number, height = Infinity): number {
  const need = needOf(items);
  if (need === 0) return 0;
  const narrow = Math.min(need + COLUMN_GAP, width * GUTTER_SHARE);
  if (narrow === need + COLUMN_GAP || fitsColumn(fitTexts(items), narrow - COLUMN_GAP, height))
    return narrow;
  return Math.min(need + COLUMN_GAP, width * WIDE_SHARE);
}

/**
 * O(primitives x items) Pixels a block (code, table, an external engine) leaves free on its right for the callouts that
 * point into it, gap included; 0 when none do. An illustration places its own columns on both sides instead.
 */
export const rightGutter = (
  id: string,
  ctx: Pick<RenderCtx, "primitives" | "width"> & { readonly height?: number },
): number => gutterFor(calloutsAt(ctx.primitives, id), ctx.width, ctx.height);
