import type { JsonValue } from "../json.js";

export const MOMENT_TITLE_MAX = 80;
export const PINNED_NAME_MAX = 60;

/** A reproducible panel state. `spec` is a SceneSpec filled from a composition template. */
export interface Moment {
  readonly id: string;
  readonly threadId: string;
  readonly sessionId: string;
  readonly turnId: string;
  readonly parentMomentId: string | null;
  readonly title: string;
  readonly figNumber: number;
  readonly pinnedName: string | null;
  readonly spec: JsonValue;
  readonly userParams: Readonly<Record<string, number | string | boolean>>;
  readonly activityId: string | null;
  readonly createdAt: Date;
}
