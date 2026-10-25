import { MOTION_LIMITS, type MotionFrame } from "./plan.js";
/** Shared aggregate budget is charged before cloning nested endpoints or baselines. */
export class MotionValueBudget {
  private items = 0;
  private bytes = 0;
  identity(value: string): void {
    if (!value.length || value.length > MOTION_LIMITS.identityLength)
      throw new Error("motion identity exceeds budget");
    this.consume(value);
  }
  consume(value: unknown, depth = 0, maxDepth = 16): void {
    if (++this.items > MOTION_LIMITS.valueItems || depth > maxDepth)
      throw new Error("motion values exceed aggregate budget");
    if (Array.isArray(value)) {
      if (value.length > 50_000) throw new Error("motion array exceeds value budget");
      for (const child of value) this.consume(child, depth + 1, maxDepth);
      return;
    }
    this.bytes += scalarBytes(value);
    if (this.bytes > MOTION_LIMITS.valueBytes) throw new Error("motion values exceed byte budget");
  }
}

function scalarBytes(value: unknown): number {
  if (typeof value === "string" && value.length <= 2000)
    return new TextEncoder().encode(value).byteLength;
  if (typeof value === "number" && Number.isFinite(value)) return 8;
  throw new Error("invalid motion value");
}

export function chargeFrame(budget: MotionValueBudget, frame: MotionFrame): void {
  let targets = 0;
  for (const id in frame) {
    if (!Object.hasOwn(frame, id)) continue;
    if (++targets > MOTION_LIMITS.targets)
      throw new Error("motion baseline target budget exceeded");
    budget.identity(id);
    const properties = frame[id];
    if (!properties || typeof properties !== "object" || Array.isArray(properties))
      throw new Error("invalid motion baseline");
    chargeProperties(budget, properties);
  }
}
function chargeProperties(budget: MotionValueBudget, properties: MotionFrame[string]): void {
  let count = 0;
  for (const key in properties) {
    if (!Object.hasOwn(properties, key)) continue;
    if (++count > MOTION_LIMITS.properties)
      throw new Error("motion baseline property budget exceeded");
    budget.identity(key);
    budget.consume(properties[key]);
  }
}
