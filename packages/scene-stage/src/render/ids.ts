import type { StageContext } from "../types.js";
export const resourceId = (context: StageContext, id: string): string =>
  `${context.namespace ?? "stage"}-${id}`;
