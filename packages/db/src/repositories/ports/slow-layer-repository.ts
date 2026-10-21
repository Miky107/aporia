export type SlowLayerKind = "canvas" | "svg";

// Checked drawing code for the slow-layer frame, one row per sandbox_ref. momentId is the tutor's public moment id.
export interface SlowLayer {
  readonly sandboxRef: string;
  readonly threadId: string;
  readonly sessionId: string;
  readonly momentId: string;
  readonly turnId: string;
  readonly kind: SlowLayerKind;
  readonly code: string;
  readonly concept: string;
  readonly gapReportedAt: Date | null;
  readonly createdAt: Date;
}

export type NewSlowLayer = Omit<SlowLayer, "gapReportedAt" | "createdAt">;

export interface SlowLayerRepository {
  // Fails for a thread the learner cannot see.
  insert(learnerId: string, layer: NewSlowLayer): Promise<void>;
  // Null for an unknown ref, and for another learner's (RLS hides it).
  get(learnerId: string, sandboxRef: string): Promise<SlowLayer | null>;
  // Marks the layer's one catalog.gap. True only for the call that set the mark; false when already set or not visible.
  markGap(learnerId: string, sandboxRef: string): Promise<boolean>;
}
