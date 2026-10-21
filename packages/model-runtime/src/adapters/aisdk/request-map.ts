import type { LanguageModelV4CallOptions, LanguageModelV4Message } from "@ai-sdk/provider";
import type { ModelRequest, OutputSpec, SystemBlock } from "../../domain/request.js";
import { providerOptionsOf, sdkReasoningOf, type Family } from "./families.js";

/** Where the structured JSON arrives from in the stream. */
export type JsonSource = "none" | "text" | "tool";

export const jsonSourceOf = (output: OutputSpec): JsonSource => {
  if (output.kind === "text") return "none";
  return output.strategy === "forced-tool" ? "tool" : "text";
};

/**
 * Blocks in order become system messages. Explicit markers go on the first `cacheBreakpoints` cacheable blocks,
 * which are the stable layers; the volatile tail never gets one.
 */
function systemMessages(blocks: readonly SystemBlock[], family: Family): LanguageModelV4Message[] {
  const marker = family.cacheMarker;
  let breakpoints = 0;
  return blocks.map((b): LanguageModelV4Message => {
    if (b.cache && marker !== undefined && breakpoints < family.cacheBreakpoints) {
      breakpoints += 1;
      return { role: "system", content: b.text, providerOptions: marker };
    }
    return { role: "system", content: b.text };
  });
}

function promptOf(req: ModelRequest, family: Family): LanguageModelV4Message[] {
  const turns = req.messages.map((m): LanguageModelV4Message =>
    m.role === "user"
      ? { role: "user", content: [{ type: "text", text: m.text }] }
      : { role: "assistant", content: [{ type: "text", text: m.text }] },
  );
  return [...systemMessages(req.system, family), ...turns];
}

type OutputOptions = Pick<LanguageModelV4CallOptions, "responseFormat" | "tools" | "toolChoice">;

/** Declarative strategy table: strategy -> call options. */
const OUTPUT_OPTIONS: Readonly<
  Record<string, (o: Extract<OutputSpec, { kind: "json" }>) => OutputOptions>
> = {
  "json-schema-strict": (o) => ({
    responseFormat: { type: "json", name: o.name, schema: o.schema },
  }),
  "json-schema": (o) => ({ responseFormat: { type: "json", name: o.name, schema: o.schema } }),
  "json-object": () => ({ responseFormat: { type: "json" } }),
  prompted: () => ({}),
  "forced-tool": (o) => ({
    tools: [{ type: "function", name: o.name, inputSchema: o.schema, strict: true }],
    toolChoice: { type: "tool", toolName: o.name },
  }),
};

const outputOptions = (output: OutputSpec): OutputOptions =>
  output.kind === "text"
    ? { responseFormat: { type: "text" } }
    : (OUTPUT_OPTIONS[output.strategy]?.(output) ?? {});

/** Canonical request -> `LanguageModelV4CallOptions`. `providerName` is the SDK provider `name` (the provider id) keying `providerOptions`. Pure; the only place that knows the V4 call shape. */
export function toCallOptions(
  req: ModelRequest,
  family: Family,
  providerName: string,
  signal: AbortSignal,
): LanguageModelV4CallOptions {
  const reasoning = sdkReasoningOf(family, req.reasoning);
  const providerOptions = providerOptionsOf(family, providerName, req.reasoning);
  return {
    prompt: promptOf(req, family),
    maxOutputTokens: req.maxOutputTokens,
    ...(req.temperature === undefined ? {} : { temperature: req.temperature }),
    ...(req.seed === undefined ? {} : { seed: req.seed }),
    ...outputOptions(req.output),
    ...(reasoning === undefined ? {} : { reasoning }),
    ...(providerOptions === undefined ? {} : { providerOptions }),
    abortSignal: signal,
  };
}
