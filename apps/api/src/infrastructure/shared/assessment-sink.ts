import type { AssessmentSink } from "@aporia/tutor";
import type { Logger } from "../../ports/observability.js";

/** `assess.justification` results are observed, not stored: evidence recording is a later wave (R-07 §7). */
export function createLoggingAssessmentSink(logger: Logger): AssessmentSink {
  return {
    record: (entry) => {
      logger.debug({ threadId: entry.threadId, turnId: entry.turnId }, "assessment.recorded");
    },
  };
}
