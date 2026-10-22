// Reading a figure back from the server when the host did not hand it over whole: a result without `_meta` (read by its
// ids), only the tool's arguments (read by project and figure), or nothing at all (the figure this server last showed).
import { TOOL, type FigureStateResult } from "../../../src/shared/types.js";
import type { HostPort } from "../../shared/host.js";
import { figureStateOf } from "../../shared/tool-result.js";

/** What the view knows of the figure it should show; empty asks for the last one shown. */
export interface FigureHint {
  readonly project?: string;
  readonly figure?: number;
  readonly version?: number;
}

/** The figure_state arguments that read a hint: the exact version, the figure's latest, or the last figure shown. O(1). */
export function readArgs(h: FigureHint): Record<string, unknown> {
  if (h.project !== undefined && h.figure !== undefined)
    return h.version === undefined
      ? { project: h.project, figure: h.figure, version: 1, follow: true }
      : { project: h.project, figure: h.figure, version: h.version };
  return { latest: true, ...(h.project === undefined ? {} : { project: h.project }) };
}

/** The figure a hint names, read from the server; undefined when the call fails or names none. */
export async function readBack(
  port: Pick<HostPort, "callTool">,
  hint: FigureHint,
): Promise<FigureStateResult | undefined> {
  const reply = await port.callTool(TOOL.figureState, readArgs(hint)).catch(() => undefined);
  return reply ? figureStateOf(reply) : undefined;
}

/** The hint in a tool's arguments (OpenAI hosts expose them as `toolInput`): its project and figure, if any. O(1). */
export function hintOfInput(input: unknown): FigureHint | undefined {
  if (input === null || typeof input !== "object") return undefined;
  const { project, figure } = input as Record<string, unknown>;
  if (typeof project !== "string") return undefined;
  return Number.isInteger(figure) ? { project, figure: figure as number } : { project };
}
