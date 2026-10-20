import { createHash } from "node:crypto";
import type { EvalCase } from "../cases/schema";

/** sha256 (hex) of the sorted `id@rev` list joined by newlines: identifies the exact case set a baseline was measured on. */
export function goldenHash(cases: readonly Pick<EvalCase, "id" | "rev">[]): string {
  const lines = cases.map((evalCase) => `${evalCase.id}@${String(evalCase.rev)}`).sort();
  return createHash("sha256").update(lines.join("\n")).digest("hex");
}
