import type { StageContext } from "../types.js";
export const resourceId = (context: StageContext, id: string): string =>
  [context.namespace ?? "stage", id].map(resourceComponent).join("-");
export const resourceComponent = (id: string): string => `${String(id.length)}-${id}`;
