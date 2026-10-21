import { createHash } from "node:crypto";

export interface CompileInput {
  readonly goal: string;
  // Material id and the version the compiler read (content hash or revision). Order does not matter.
  readonly materials: readonly { readonly id: string; readonly version: string }[];
  // Outline sections the compiler placed concepts into. Document order matters, so the array keeps its order.
  readonly outline: readonly { readonly id: string; readonly title: string }[];
  // Concept keys the compiler was asked to reuse. A set, so their order does not matter.
  readonly existingKeys: readonly string[];
}

// Same inputs give the same hash, so recompiling without changes reuses the stored version. Every field the compiler
// reads is part of the hash: a changed outline or a changed set of existing keys changes the draft and must change it.
export function compileInputHash(input: CompileInput): string {
  const canonical = {
    goal: input.goal.trim().replace(/\s+/g, " "),
    materials: [...input.materials]
      .map((m) => ({ id: m.id, version: m.version }))
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
    outline: input.outline.map((section) => ({ id: section.id, title: section.title })),
    existingKeys: [...new Set(input.existingKeys)].sort(),
  };
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}
