import { CurriculumVersionSchema } from "@aporia/core/generated";
import type { OutlineSection } from "@aporia/graph";
import { notFound } from "../../domain/errors.js";
import { DEFAULT_LANG } from "../../domain/thread/thread.js";
import type {
  CurriculumCompileOptions,
  CurriculumSource,
  CurriculumSourceInput,
  CurriculumStore,
} from "../../ports/curriculum.js";
import type { MaterialRecord, MaterialsStore } from "../../ports/materials-store.js";
import type { MaterialOutlineNode } from "../../ports/materials.js";
import type { ThreadRepository } from "../../ports/repositories.js";

/** Ready materials one compile reads, newest first. The same cap bounds the materialIds a request may name. */
export const CURRICULUM_MATERIAL_LIMIT = 20;

/** Caps that keep every compiler input inside the curriculum.compile contract (CurriculumInputSchema). */
export const SOURCE_LIMITS = {
  outline: 80,
  title: 200,
  document: 24000,
  existingKeys: 200,
} as const;

export interface CurriculumSourceDeps {
  readonly threads: Pick<ThreadRepository, "findById">;
  readonly materials: Pick<MaterialsStore, "list" | "get">;
  readonly curriculum: Pick<CurriculumStore, "latest">;
}

/**
 * Reads the compiler inputs of an owned thread. Without `materialIds` the materials are the owner's ready library:
 * materials are owner scoped and no thread-to-material link exists yet (ADR-042), so every thread of the owner compiles
 * the same library. With `materialIds` the compile reads exactly those ready materials, in the order given.
 */
export function createCurriculumSource(deps: CurriculumSourceDeps): CurriculumSource {
  return {
    async load(
      ownerId,
      threadId,
      options: CurriculumCompileOptions = {},
    ): Promise<CurriculumSourceInput> {
      const thread = await deps.threads.findById(ownerId, threadId);
      if (!thread) throw notFound("thread");
      const materials = await readyMaterials(deps.materials, ownerId, options.materialIds);
      const latest = await deps.curriculum.latest(ownerId, threadId);
      return {
        goal: options.goal ?? thread.goal,
        lang: thread.lang ?? DEFAULT_LANG,
        outline: outlineOf(materials),
        document: documentOf(materials),
        existingKeys: latest ? existingKeysOf(latest.compiled) : [],
        materials: materials.map((material) => ({ id: material.id, version: material.sha256 })),
      };
    },
  };
}

/** The ready materials a compile reads: the newest library, or the named ids in request order. Missing ones are skipped. */
async function readyMaterials(
  store: Pick<MaterialsStore, "list" | "get">,
  ownerId: string,
  materialIds: readonly string[] | undefined,
): Promise<MaterialRecord[]> {
  if (materialIds === undefined) {
    return (await store.list(ownerId, CURRICULUM_MATERIAL_LIMIT)).filter(
      (material) => material.status === "ready",
    );
  }
  const found = await Promise.all(materialIds.map((id) => store.get(ownerId, id)));
  return found.filter(
    (material): material is MaterialRecord => material !== undefined && material.status === "ready",
  );
}

/** Each material is one section, followed by its headings in document order. Ids are unique within one input. */
export function outlineOf(materials: readonly MaterialRecord[]): OutlineSection[] {
  const sections: OutlineSection[] = [];
  for (const material of materials) {
    pushSection(sections, material.id, material.title);
    for (const node of flatten(material.outline)) pushSection(sections, material.id, node.title);
  }
  return sections;
}

function pushSection(sections: OutlineSection[], materialId: string, title: string): void {
  const clean = title.trim();
  if (clean.length === 0 || sections.length >= SOURCE_LIMITS.outline) return;
  const order = sections.length;
  sections.push({
    id: `${materialId}#${String(order)}`,
    title: clip(clean, SOURCE_LIMITS.title),
    order,
  });
}

function flatten(nodes: readonly MaterialOutlineNode[]): MaterialOutlineNode[] {
  return nodes.flatMap((node) => [node, ...flatten(node.children)]);
}

/** The summaries of the ready materials, with their titles, capped to the document limit. */
export function documentOf(materials: readonly MaterialRecord[]): string {
  const parts = materials
    .filter((material) => material.summary !== null && material.summary.trim().length > 0)
    .map((material) => `# ${material.title}\n${material.summary ?? ""}`);
  return clip(parts.join("\n\n"), SOURCE_LIMITS.document);
}

function existingKeysOf(compiled: unknown): string[] {
  return CurriculumVersionSchema.shape.compiled
    .parse(compiled)
    .concepts.map((concept) => concept.key)
    .slice(0, SOURCE_LIMITS.existingKeys);
}

/** Cuts to `max` UTF-16 units (the unit zod's max counts) without leaving a lone high surrogate. */
function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const last = head.charCodeAt(head.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? head.slice(0, -1) : head;
}
