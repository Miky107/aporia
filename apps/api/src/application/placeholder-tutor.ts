import { buildFunctionCurveMoment, DEFAULT_CURVE_EXPR } from "../domain/moment/function-curve.js";
import { buildQuestionPatch } from "../domain/moment/patch.js";
import type { Moment } from "../domain/moment/moment.js";
import { placeholderTutorChunks } from "../domain/tutor/placeholder.js";
import type { Session } from "../domain/session/session.js";
import type { Thread } from "../domain/thread/thread.js";
import { withLastMoment } from "../domain/thread/thread.js";
import type { Ports } from "../ports/runtime.js";
import type { Emitter } from "./emitter.js";
import { momentPatchBody, momentView, tutorChunkBody } from "./views.js";

export interface TutorInput {
  readonly thread: Thread;
  readonly session: Session;
  readonly turnId: string;
  readonly parentMomentId: string | null;
}

export interface PlaceholderTutor {
  /** Emits the fixed Phase 0 reply: tutor.delta chunks, moment.created, then one moment.patch. */
  respond(input: TutorInput): Promise<Moment>;
}

// TODO(ai): replace with the real tutor pipeline (LLM + composer) and move it off the request path.
export function createPlaceholderTutor(
  ports: Pick<Ports, "threads" | "moments" | "clock" | "ids">,
  emitter: Emitter,
): PlaceholderTutor {
  return {
    respond: async ({ thread, session, turnId, parentMomentId }) => {
      const existing = await ports.moments.listByThread(thread.id);
      const figNumber = existing.length + 1;
      const moment = buildFunctionCurveMoment({
        id: ports.ids.next(),
        threadId: thread.id,
        sessionId: session.id,
        turnId,
        parentMomentId,
        figNumber,
        now: ports.clock.now(),
      });
      await ports.moments.save(moment);
      await ports.threads.save(withLastMoment(thread, moment.id, ports.clock.now()));

      const base = { sessionId: session.id, turnId };
      for (const chunk of placeholderTutorChunks(moment.id, figNumber, DEFAULT_CURVE_EXPR)) {
        await emitter.emit({ ...base, type: "tutor.delta", body: tutorChunkBody(chunk) });
      }
      await emitter.emit({ ...base, type: "moment.created", body: momentView(moment) });
      await emitter.emit({ ...base, type: "moment.patch", body: momentPatchBody(buildQuestionPatch(moment.id)) });
      return moment;
    },
  };
}
