/** Events the api records itself: persisted in the session log but never streamed to the client. */
export const USER_UTTERANCE_EVENT = "user.utterance";
export const MOMENT_FOCUS_EVENT = "moment.focus";
export const MOMENT_PIN_EVENT = "moment.pin";
/** A challenge attempt read as evidence (ADR-008/023); the coverage ledger marks its concept from it. */
export const EVIDENCE_RECORDED_EVENT = "evidence.recorded";
