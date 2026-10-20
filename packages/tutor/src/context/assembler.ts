import { hashOf, type AssembledContext, type ContextBlock } from "@aporia/model-runtime";
import { PROMPTS, type TaskId } from "@aporia/core/generated";
import { CHARS_PER_TOKEN, KEEP_LAST_TURNS, blockIdOf, blocksFor, limitOf, type BlockSpec } from "./blocks.js";
import { RENDERERS, type ContextSource } from "./render.js";

const TRUNCATION_MARK = "…";
const MEMO_CAP = 64;

function fit(spec: BlockSpec, text: string): string | undefined {
  const limit = spec.maxTokens * CHARS_PER_TOKEN;
  if (spec.priority === 0 || text.length <= limit) return text;
  if (spec.overflow === "omit") return undefined;
  if (spec.overflow === "keep-last") return keepLast(text, limit);
  return `${text.slice(0, limit - TRUNCATION_MARK.length)}${TRUNCATION_MARK}`;
}

/** Drops the oldest lines first, never the last `KEEP_LAST_TURNS`; the kept ones are truncated if still too long. */
function keepLast(text: string, limit: number): string {
  const lines = text.split("\n");
  while (lines.length > KEEP_LAST_TURNS && lines.join("\n").length > limit) lines.shift();
  const joined = lines.join("\n");
  return joined.length <= limit ? joined : `${TRUNCATION_MARK}${joined.slice(joined.length - limit + TRUNCATION_MARK.length)}`;
}

function toBlock(spec: BlockSpec, text: string, src: ContextSource): ContextBlock {
  const eventIds = spec.id === "recent.turns" ? [...src.state.recentEventIds] : [];
  return { id: spec.id, text, priority: spec.priority, chars: text.length, hash: hashOf(text), eventIds, nodeIds: [] };
}

export interface Assembler {
  /** Blocks the task's prompt declares (`PROMPTS[task].context`), each within its own budget. */
  assemble(taskId: TaskId, src: ContextSource): AssembledContext;
}

export function createAssembler(): Assembler {
  const memo = new Map<string, string | undefined>();
  const render = (spec: BlockSpec, src: ContextSource, limit: number | undefined): string | undefined => {
    const run = (): string | undefined => {
      const raw = RENDERERS[spec.id]?.(src, limit);
      return raw === undefined || raw === "" ? undefined : fit(spec, raw);
    };
    if (spec.freshness !== "moment" || !src.moment) return run();
    const key = `${spec.id}:${src.moment.momentId}:${String(src.moment.patchSeq)}`;
    if (!memo.has(key)) {
      memo.set(key, run());
      if (memo.size > MEMO_CAP) memo.delete(memo.keys().next().value ?? key);
    }
    return memo.get(key);
  };
  return {
    assemble(taskId, src) {
      const wanted = new Map(PROMPTS[taskId].context.map((ref) => [blockIdOf(ref), limitOf(ref)] as const));
      const blocks = blocksFor(taskId).filter((b) => wanted.has(b.id)).flatMap((spec) => {
        const text = render(spec, src, wanted.get(spec.id));
        return text === undefined ? [] : [toBlock(spec, text, src)];
      });
      return { blocks };
    },
  };
}
