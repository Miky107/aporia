import { randomUUID } from "node:crypto";
import type { IdGenerator } from "../../ports/runtime.js";

export const uuidGenerator: IdGenerator = {
  next: () => randomUUID(),
};
