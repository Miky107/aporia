// Reading a figure back from the server when the host did not hand it over whole: a result without `_meta` (read by its
// ids), only the tool's arguments (read by project and figure), or nothing at all (the figure this server last showed).
import { TOOL, type FigureStateResult } from "../../../src/shared/types.js";
import type { HostPort } from "../../shared/host.js";
import { figureStateOf } from "../../shared/tool-result.js";

/** What the view knows of the figure it should show. Without a project and a figure there is nothing to read back. */
export interface FigureHint {
  readonly project?: string;
  readonly figure?: number;
  readonly version?: number;
  /** The card the result opened, when the host kept it (decision 004: the newest card of a figure is live and earlier cards are history). */
  readonly card?: string;
}

/**
 * The figure_state arguments that read a hint: the exact version (with its card, so a superseded card reads its own
 * version) or the figure's latest. Never another figure: undefined when the hint does not name its figure. O(1).
 */
export function readArgs(h: FigureHint): Record<string, unknown> | undefined {
  if (h.project === undefined || h.figure === undefined) return undefined;
  if (h.version === undefined)
    return { project: h.project, figure: h.figure, version: 1, follow: true };
  return {
    project: h.project,
    figure: h.figure,
    version: h.version,
    ...(h.card === undefined ? {} : { card: h.card }),
  };
}

/** The figure a hint names as the card asked for it, and whether another card of the figure is live. */
export interface ReadBack {
  readonly state: FigureStateResult;
  readonly superseded: boolean;
}

/**
 * The figure a hint names, read from the server; undefined when the call fails or the hint names no figure. A card that
 * kept its id (`hint.card`) is its own card even when the server names another as live: it is superseded. One that did
 * not takes the live card.
 */
export async function readBack(
  port: Pick<HostPort, "callTool">,
  hint: FigureHint,
): Promise<ReadBack | undefined> {
  const args = readArgs(hint);
  if (args === undefined) return undefined;
  const reply = await port.callTool(TOOL.figureState, args).catch(() => undefined);
  const state = reply ? figureStateOf(reply) : undefined;
  if (!state) return undefined;
  const own = hint.card ?? state.card;
  if (own === state.card) return { state, superseded: false };
  return { state: { ...state, ...(own === undefined ? {} : { card: own }) }, superseded: true };
}

/** The hint in a tool's arguments (OpenAI hosts expose them as `toolInput`): its project and figure, if any. O(1). */
export function hintOfInput(input: unknown): FigureHint | undefined {
  if (input === null || typeof input !== "object") return undefined;
  const { project, figure } = input as Record<string, unknown>;
  if (typeof project !== "string") return undefined;
  return Number.isInteger(figure) ? { project, figure: figure as number } : { project };
}
