// view_log (app only): what the figure view saw, for diagnosing a host that renders it blank (connected, tool input and
// result received, fallback taken, render ok or failed). One line in the server log, prefixed "view"; nothing else.
import { z } from "zod";
import { viewLine } from "../log/summary.js";
import { NO_LOG } from "../ports/request-log.js";
import { RESOURCE, TOOL } from "../shared/types.js";
import { type ToolDeps, type ToolSpec, defineTool, textResult } from "./context.js";

const shape = {
  event: z.string().min(1).max(40),
  detail: z.string().max(300).optional(),
} satisfies z.ZodRawShape;

export const viewLogTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.viewLog,
    title: "View diagnostics",
    description:
      "Internal to the figure view (app-only); never call it from the conversation. Writes view diagnostics to the server log.",
    shape,
    ui: RESOURCE.figure,
    appOnly: true,
    handler: (input) => {
      const at = deps.clock.now().toISOString();
      (deps.log ?? NO_LOG).write(
        viewLine(at, deps.client?.() ?? "", input.event, input.detail ?? ""),
      );
      return Promise.resolve(textResult("ok"));
    },
  });
