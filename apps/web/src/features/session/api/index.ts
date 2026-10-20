import { createSession } from "./sessions";
import { postFocus, postPin } from "./moments";
import { createThread } from "./threads";
import { postTurn } from "./turns";

export { ApiError, API_BASE_PATH, sendRequest, requestJson } from "./http";
export type { FetchLike } from "./http";
export { postFocus, postPin };

/** The operations a learner turn needs. Injected into submitLearnerTurn for tests. */
export interface TurnApi {
  readonly createThread: typeof createThread;
  readonly createSession: typeof createSession;
  readonly postTurn: typeof postTurn;
}

export const turnApi: TurnApi = { createThread, createSession, postTurn };
