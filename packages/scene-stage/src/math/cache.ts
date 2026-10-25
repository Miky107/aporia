import type { MathGraphic } from "../types.js";
import type { Subpath } from "../geometry/paths.js";
type Value =
  | { kind: "math"; graphic: MathGraphic }
  | { kind: "contour"; key: string; paths: readonly Subpath[] };

/** Typeset sources and prepared contours share one in-memory allowance. No persistent cache. */
export class GraphicCache {
  private readonly entries = new Map<unknown, { value: Value; bytes: number }>();
  private bytes = 0;
  constructor(readonly limit = 16 * 1024 * 1024) {}
  get(key: unknown): Value | undefined {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }
  set(key: unknown, value: Value, bytes: number): void {
    if (!Number.isFinite(bytes) || bytes < 0 || bytes > this.limit)
      throw new Error("visual geometry exceeds cache budget");
    const old = this.entries.get(key);
    this.entries.delete(key);
    this.bytes -= old?.bytes ?? 0;
    while (this.bytes + bytes > this.limit) {
      const first = this.entries.entries().next().value;
      if (!first) break;
      this.entries.delete(first[0]);
      this.bytes -= first[1].bytes;
    }
    this.entries.set(key, { value, bytes });
    this.bytes += bytes;
  }
  clear(): void {
    this.entries.clear();
    this.bytes = 0;
  }
  usage(): { bytes: number; entries: number; limit: number } {
    return { bytes: this.bytes, entries: this.entries.size, limit: this.limit };
  }
}
export const graphicCache = new GraphicCache();
