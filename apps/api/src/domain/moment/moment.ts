export const MOMENT_TITLE_MAX = 80;
export const PINNED_NAME_MAX = 60;

/** What the api needs to know about a moment the tutor produced. The scene itself never crosses this layer. */
export interface MomentRef {
  readonly id: string;
  readonly threadId: string;
  readonly sessionId: string;
  readonly turnId: string;
  readonly title: string;
  readonly figNumber: number;
  readonly pinnedName: string | null;
}
