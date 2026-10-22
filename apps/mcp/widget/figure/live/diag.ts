// The view's diagnostics (requirement: a host that renders the figure blank leaves a trace): a few events sent to the
// app-only view_log tool, at most LIMIT per view, never awaited, never allowed to break the drawing.
import { TOOL } from "../../../src/shared/types.js";
import type { HostPort } from "../../shared/host.js";
import type { ToolResultLike } from "../../shared/tool-result.js";

export const DIAG_LIMIT = 20;

export type Diag = (event: string, detail?: string) => void;

/** A diagnostics sender over `port`, quiet after `limit` events. */
export function viewDiag(port: Pick<HostPort, "callTool">, limit = DIAG_LIMIT): Diag {
  let sent = 0;
  return (event, detail = "") => {
    if (sent >= limit) return;
    sent += 1;
    try {
      void port
        .callTool(TOOL.viewLog, { event, detail: detail.slice(0, 300) })
        .catch(() => undefined);
    } catch {
      // A host without server tools: the view draws all the same.
    }
  };
}

/** What a tool result carried, for the log: which parts were there and which figure they name. O(keys). */
export function resultShape(r: ToolResultLike): string {
  const sc = r.structuredContent;
  const meta = r._meta;
  const ids =
    sc !== null && typeof sc === "object"
      ? ["project", "figure", "version"]
          .map((k) => `${k}=${String((sc as Record<string, unknown>)[k])}`)
          .join(" ")
      : "";
  return [
    `structuredContent=${sc === undefined ? "no" : "yes"}`,
    `_meta=${meta === undefined ? "no" : `{${meta !== null && typeof meta === "object" ? Object.keys(meta).slice(0, 8).join(",") : ""}}`}`,
    `isError=${String(r.isError === true)}`,
    ids,
  ]
    .filter((p) => p !== "")
    .join(" ");
}
