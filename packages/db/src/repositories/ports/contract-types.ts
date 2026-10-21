// TODO(contracts): replace with generated types (packages/core/generated, pnpm contracts:build).
// Mirrors contracts/schemas/{thread,moment,consent}.schema.yaml.

export type ThreadMode = "learn" | "practice" | "studio" | "research" | "debug";
export type ThreadState = "active" | "paused" | "closed" | "archived";
// Who set the mode: no reading yet, the tutor's reading, or the person (read from the stance in the engine JSON).
export type ThreadModeSource = "pending" | "inferred" | "person";
export type ExperimentArm = "aporia" | "aporia-chat";
export type ConsentKind =
  | "data_for_evals"
  | "audio_retention_days"
  | "mcp_server"
  | "provider_without_zdr"
  | "debug_consent";

export type UserParams = Record<string, number | string | boolean>;

export interface Thread {
  readonly id: string;
  readonly title: string;
  readonly mode: ThreadMode;
  readonly modeSource: ThreadModeSource;
  readonly state: ThreadState;
  readonly contractId: string | null;
  readonly rootGoalNodeId: string | null;
  readonly lastMomentId: string | null;
  readonly experimentArm: ExperimentArm | null;
  // BCP-47 tag chosen for the thread; null until set.
  readonly lang: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

// The contract's activityId is not stored on moments (activities.moment_id points the other way).
export interface Moment {
  readonly id: string;
  readonly threadId: string;
  readonly sessionId: string;
  readonly parentMomentId: string | null;
  readonly turnId: string;
  readonly title: string;
  readonly figNumber: number;
  readonly thumbRef: string | null;
  readonly spec: Record<string, unknown>;
  readonly userParams: UserParams;
  readonly createdAt: Date;
}

export interface Consent {
  readonly id: string;
  readonly kind: ConsentKind;
  readonly scope: Record<string, unknown> | null;
  readonly grantedAt: Date;
  readonly revokedAt: Date | null;
}
