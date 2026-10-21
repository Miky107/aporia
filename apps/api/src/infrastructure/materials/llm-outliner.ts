import type {
  MaterialOutline as GeneratedOutline,
  MaterialOutlineInput,
} from "@aporia/core/generated";
import type { TaskDefinition, TaskResult } from "@aporia/model-runtime";
import type {
  MaterialOutline,
  MaterialOutlineNode,
  MaterialOutliner,
} from "../../ports/materials.js";

/** Caps applied to the material before the model sees it, so every input satisfies the task schema. */
export const OUTLINE_LIMITS = { title: 200, headings: 200, heading: 200, excerpt: 2000 } as const;

/** Runs one typed task with the caller's run context (session, tenancy, budget) and resolves to its result. */
export type RunOutlineTask = (
  task: TaskDefinition<MaterialOutlineInput, GeneratedOutline>,
  input: MaterialOutlineInput,
  signal: AbortSignal,
) => Promise<TaskResult<GeneratedOutline>>;

export interface LlmOutlinerDeps {
  /** The material.outline task (packages/tutor). Injected so this module does not depend on the tutor's export surface. */
  readonly task: TaskDefinition<MaterialOutlineInput, GeneratedOutline>;
  readonly run: RunOutlineTask;
}

interface OutlineRequest {
  readonly title: string;
  readonly kind: MaterialOutlineInput["kind"];
  readonly headings: readonly string[];
  readonly excerpt: string;
}

/**
 * Outliner backed by the material.outline task. A task that fails resolves to an empty outline, so the material stays
 * ready without one. An aborted signal rejects; other exceptions from `run` propagate to the caller.
 */
export function createLlmOutliner(deps: LlmOutlinerDeps): MaterialOutliner {
  return {
    async outline(input, signal) {
      const effective = signal ?? new AbortController().signal;
      const result = await deps.run(deps.task, toTaskInput(input), effective);
      if (result.ok) return toOutline(result.output);
      if (effective.aborted)
        throw new Error("material.outline aborted", { cause: effective.reason });
      return { summary: null, outline: [] };
    },
  };
}

/** Caps and tidies the parsed material: blank headings are dropped, every text is cut to its limit. */
export function toTaskInput(input: OutlineRequest): MaterialOutlineInput {
  return {
    title: clip(input.title.trim(), OUTLINE_LIMITS.title),
    kind: input.kind,
    headings: input.headings
      .map((heading) => clip(heading.trim(), OUTLINE_LIMITS.heading))
      .filter((heading) => heading.length > 0)
      .slice(0, OUTLINE_LIMITS.headings),
    excerpt: clip(input.excerpt, OUTLINE_LIMITS.excerpt),
  };
}

/** Cuts to `max` UTF-16 units, the unit zod's string length counts, without leaving a lone high surrogate. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const last = head.charCodeAt(head.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? head.slice(0, -1) : head;
}

export function toOutline(output: GeneratedOutline): MaterialOutline {
  return { summary: output.summary, outline: nestHeadings(output.outline) };
}

interface Draft {
  title: string;
  children: Draft[];
}

/**
 * Builds the tree from a flat, ordered list of levels. A heading nests under the nearest earlier heading of a smaller
 * level, so a level that skips steps attaches to the nearest open ancestor; a heading with no such ancestor is a root.
 */
export function nestHeadings(items: GeneratedOutline["outline"]): readonly MaterialOutlineNode[] {
  const roots: Draft[] = [];
  const open: { level: number; node: Draft }[] = [];
  for (const item of items) {
    let top = topOf(open);
    while (top !== undefined && top.level >= item.level) {
      open.pop();
      top = topOf(open);
    }
    const node: Draft = { title: item.title, children: [] };
    if (top === undefined) roots.push(node);
    else top.node.children.push(node);
    open.push({ level: item.level, node });
  }
  return roots;
}

function topOf<T>(stack: readonly T[]): T | undefined {
  return stack[stack.length - 1];
}
