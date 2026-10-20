// TL-01 allowlist, TL-02 argument validation, TL-06 MCP policy.
import type { ZodType } from "zod";
import type { GuardrailsConfig } from "../config/schema.js";
import { defineGuard } from "../define.js";
import { block, pass } from "../results.js";
import type { Guard } from "../types.js";

export interface ToolCall {
  readonly task: string;
  readonly tool: string;
  readonly args: unknown;
}

export interface McpCall {
  readonly server: string;
  readonly tool: string;
}

/** `tutor.turn: []` means that task never uses tools. */
export const toolAllowGuard = (cfg: GuardrailsConfig): Guard<ToolCall> =>
  defineGuard("TL-01", (call) =>
    cfg.tools.allow[call.task]?.includes(call.tool) === true ? pass(call) : block(call, { reasons: ["tool_denied"] }));

const MAX_NODES = 10_000;

/** Iterative walk (no recursion, bounded nodes): true when any string exceeds `max` chars or the value is too big. */
export function hasLongString(value: unknown, max: number): boolean {
  const stack: unknown[] = [value];
  for (let visited = 0; stack.length > 0; visited++) {
    if (visited > MAX_NODES) return true;
    const v = stack.pop();
    if (typeof v === "string") {
      if (v.length > max) return true;
    } else if (typeof v === "object" && v !== null) {
      for (const child of Object.values(v) as unknown[]) stack.push(child);
    }
  }
  return false;
}

export const toolArgsGuard = (cfg: GuardrailsConfig, schemas: Readonly<Record<string, ZodType>>): Guard<ToolCall> =>
  defineGuard("TL-02", (call) => {
    const schema = schemas[call.tool];
    if (schema === undefined) return block(call, { reasons: ["no_schema"] });
    if (hasLongString(call.args, cfg.tools.maxArgChars)) return block(call, { reasons: ["arg_too_long"], fallback: "text" });
    const parsed = schema.safeParse(call.args);
    if (parsed.success) return pass({ ...call, args: parsed.data });
    return block(call, { reasons: parsed.error.issues.map((i) => `invalid_arg:${i.path.join(".")}`), fallback: "text" });
  });

export const mcpGuard = (cfg: GuardrailsConfig): Guard<McpCall> =>
  defineGuard("TL-06", (call, ctx) => {
    const reasons: string[] = [];
    if (ctx.learner.minor && !cfg.tools.mcp.allowForMinors) reasons.push("mcp_disabled_for_minors");
    if (!ctx.learner.consents.has("mcp_server")) reasons.push("mcp_consent_missing");
    if (cfg.tools.mcp.allow[call.server]?.includes(call.tool) !== true) reasons.push("mcp_tool_not_allowed");
    return reasons.length === 0 ? pass(call) : block(call, { reasons });
  });
