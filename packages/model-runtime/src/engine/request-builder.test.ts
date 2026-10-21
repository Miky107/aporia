import { describe, expect, it } from "vitest";
import { snapshotRequest } from "../testing/index.js";
import { makeEntry } from "../registry/test-fixtures.js";
import { compileTemplate } from "../template/template.js";
import type { ModelEntry } from "../registry/catalog-schema.js";
import {
  buildRegistry,
  block,
  contractOf,
  ctxOf,
  docTask,
  textTask,
  type TaskInput,
} from "./test-fixtures.js";
import { resolveDeps } from "./defaults.js";
import { buildRequest, type BuiltRequest, type RequestSource } from "./request-builder.js";
import type { TaskDefinition } from "../registry/tasks.js";
import type { RunContext } from "../domain/context.js";
import type { StructuredStrategy, SystemBlock } from "../domain/request.js";
import { FAMILIES } from "../adapters/aisdk/families.js";
import { toCallOptions } from "../adapters/aisdk/request-map.js";

function sourceFor(
  task: TaskDefinition<TaskInput, unknown>,
  ctx: RunContext = ctxOf(),
  policy = {},
): RequestSource {
  const compiled = compileTemplate(task.contract);
  if (!compiled.ok) throw new Error(compiled.error.message);
  return {
    deps: resolveDeps({ registry: buildRegistry(), providers: new Map(), policy }),
    contract: task.contract,
    output: task.output,
    template: compiled.value,
    vars: (c) => task.vars({ q: "hi" }, c),
    ctx,
    strategies: new Map<string, StructuredStrategy | undefined>(),
  };
}

const entry = (over: Partial<ModelEntry> = {}): ModelEntry => makeEntry("M", over);

describe("buildRequest: text", () => {
  it("renders system and user messages with the text strategy", () => {
    const built = buildRequest(sourceFor(textTask()), entry());
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.value.strategy).toBe("text");
    expect(built.value.request.output).toEqual({ kind: "text" });
    expect(built.value.request.messages).toEqual([{ role: "user", text: "hi" }]);
    expect(built.value.request.model).toEqual({ modelId: "M", providerModelId: "pm-M" });
    expect(built.value.requestHash).toMatch(/^[0-9a-f]{64}$/);
    expect(built.value.trimmed).toEqual([]);
  });

  it("falls back to a neutral user message when the template has none", () => {
    const built = buildRequest(
      sourceFor(textTask({ sections: { system: "only system" } })),
      entry(),
    );
    expect(built.ok && built.value.request.messages).toEqual([{ role: "user", text: "Proceed." }]);
  });

  it("produces a stable hash and a stable canonical snapshot", () => {
    const a = buildRequest(sourceFor(textTask()), entry());
    const b = buildRequest(sourceFor(textTask()), entry());
    expect(a.ok && b.ok && a.value.requestHash === b.value.requestHash).toBe(true);
    if (!a.ok) return;
    const snap = snapshotRequest(a.value.request);
    expect(JSON.parse(snap)).toEqual(JSON.parse(JSON.stringify(a.value.request)));
    expect(Object.keys(JSON.parse(snap) as object)).toEqual(
      [...Object.keys(a.value.request)].sort(),
    );
  });
});

describe("buildRequest: structured strategies", () => {
  it("selects json-schema-strict for a strict schema and strict-capable model", () => {
    const built = buildRequest(sourceFor(docTask()), entry());
    expect(built.ok && built.value.strategy).toBe("json-schema-strict");
    expect(built.ok && built.value.request.output).toMatchObject({
      kind: "json",
      strategy: "json-schema-strict",
      name: "t_one",
    });
  });

  it("honors a contract strategy override and names the forced tool", () => {
    const built = buildRequest(sourceFor(docTask({ strategy: "forced-tool" })), entry());
    expect(built.ok && built.value.request.output).toMatchObject({
      strategy: "forced-tool",
      name: "emit_t_one",
    });
  });

  it("states the schema in the cached instructions layer for json-object models", () => {
    const features = {
      ...entry().features,
      structuredOutput: { jsonSchema: "none", jsonObject: true } as const,
      tools: { calling: false, forcedChoice: false },
    };
    const built = buildRequest(sourceFor(docTask()), entry({ features }));
    expect(built.ok && built.value.strategy).toBe("json-object");
    expect(
      built.ok &&
        built.value.request.system.some(
          (s) => s.cache && s.text.includes("Respond with a single JSON object"),
        ),
    ).toBe(true);
  });

  it("fails with invalid_request when no allowed strategy exists", () => {
    const features = {
      ...entry().features,
      structuredOutput: { jsonSchema: "none", jsonObject: false } as const,
      tools: { calling: false, forcedChoice: false },
    };
    const built = buildRequest(sourceFor(docTask()), entry({ features }));
    expect(built.ok).toBe(false);
    expect(!built.ok && built.error.kind).toBe("invalid_request");
  });

  it("allows the prompted strategy only when the policy allows it", () => {
    const features = {
      ...entry().features,
      structuredOutput: { jsonSchema: "none", jsonObject: false } as const,
      tools: { calling: false, forcedChoice: false },
    };
    const built = buildRequest(
      sourceFor(docTask(), ctxOf(), { allowPrompted: true }),
      entry({ features }),
    );
    expect(built.ok && built.value.strategy).toBe("prompted");
  });

  it("memoizes the strategy per task and model", () => {
    const src = sourceFor(docTask());
    buildRequest(src, entry());
    expect([...src.strategies.entries()]).toEqual([["t.one|M", "json-schema-strict"]]);
  });
});

describe("buildRequest: reasoning and output cap", () => {
  const thinking = (controllable: boolean): ModelEntry =>
    entry({
      features: {
        ...entry().features,
        reasoning: { mode: "default-on", controllable, format: "channel" },
        reasoningAllowance: 500,
      },
    });

  it("switches reasoning off for economy tasks on controllable models", () => {
    const built = buildRequest(
      sourceFor(textTask({ costTier: "economy", reasoning: "default" })),
      thinking(true),
    );
    expect(built.ok && built.value.request.reasoning).toBe("off");
    expect(built.ok && built.value.request.maxOutputTokens).toBe(100);
  });

  it("widens the output cap for default-on models that cannot be switched off", () => {
    const built = buildRequest(
      sourceFor(textTask({ costTier: "economy", reasoning: "low" })),
      thinking(false),
    );
    expect(built.ok && built.value.request.reasoning).toBe("low");
    expect(built.ok && built.value.request.maxOutputTokens).toBe(600);
  });

  it("caps the output at the model maximum", () => {
    const built = buildRequest(sourceFor(textTask({ maxTokens: 10_000 })), entry());
    expect(built.ok && built.value.request.maxOutputTokens).toBe(4000);
  });
});

describe("buildRequest: trimming", () => {
  const small = (): ModelEntry =>
    entry({ contextWindow: 400, features: { ...entry().features, maxOutputTokens: 200 } });
  const blocks = [block("b1", 1, 600), block("b2", 5, 600), block("b3", 9, 10)];

  it("trims the highest priority number first and re-renders", () => {
    const built = buildRequest(sourceFor(textTask(), ctxOf({ assembled: { blocks } })), small());
    expect(built.ok && built.value.trimmed).toEqual(["b3", "b2"]);
    expect(built.ok && built.value.request.system[0]?.text).toContain("b1:");
    expect(built.ok && built.value.request.system[0]?.text).not.toContain("b2:");
    expect(built.ok && built.value.estimatedInputTokens).toBeLessThanOrEqual(300);
  });

  it("does not trim when everything fits", () => {
    const built = buildRequest(sourceFor(textTask(), ctxOf({ assembled: { blocks } })), entry());
    expect(built.ok && built.value.trimmed).toEqual([]);
  });

  it("requires a valid contract object for trimming input", () => {
    expect(contractOf().timeoutMs).toBe(60_000);
  });
});

describe("buildRequest: prefix stability across turns of one thread", () => {
  const threadTask = () =>
    textTask({
      sections: {
        prefix: "Shared guidance.",
        system: "Plan one move.",
        stable: "Objective: {{ctx}}",
        state: "Recent: {{q}}",
        user: "{{q}}",
      },
    });
  /** One thread: the same assembled context on every turn; only the turn input changes. */
  const THREAD_CTX = ctxOf({ assembled: { blocks: [block("objective", 1, 12)] } });
  const turn = (q: string): RequestSource => ({
    ...sourceFor(threadTask(), THREAD_CTX),
    vars: (c) => threadTask().vars({ q }, c),
  });
  const built = (q: string) => {
    const r = buildRequest(turn(q), entry());
    if (!r.ok) throw new Error(r.error.message);
    return r.value;
  };

  it("keeps the cached layers byte-identical and changes only the volatile tail", () => {
    const first = built("por que?");
    const second = built("dame un ejemplo");
    const cached = (b: BuiltRequest): SystemBlock[] => b.request.system.filter((x) => x.cache);
    expect(cached(first)).toHaveLength(3);
    expect(JSON.stringify(cached(first))).toBe(JSON.stringify(cached(second)));
    expect(first.request.system.at(-1)).toEqual({ text: "Recent: por que?", cache: false });
    expect(second.request.system.at(-1)).toEqual({ text: "Recent: dame un ejemplo", cache: false });
  });

  it("sends the same provider prompt bytes for the cached layers (anthropic mapping)", () => {
    const signal = new AbortController().signal;
    const anthropic = FAMILIES.anthropic;
    if (anthropic === undefined) throw new Error("no anthropic family");
    const prefixOf = (b: BuiltRequest) =>
      toCallOptions(b.request, anthropic, "anthropic", signal).prompt.slice(0, 3);
    expect(JSON.stringify(prefixOf(built("por que?")))).toBe(
      JSON.stringify(prefixOf(built("otra pregunta"))),
    );
  });
});
