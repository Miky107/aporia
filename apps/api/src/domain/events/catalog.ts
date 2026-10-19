/** Client-to-server events that are persisted but never streamed to the client. */
export const USER_UTTERANCE_EVENT = "user.utterance";
export const MOMENT_FOCUS_EVENT = "moment.focus";
export const MOMENT_PIN_EVENT = "moment.pin";

/** Server-to-client message types of the asyncapi `session-stream` channel. */
export const STREAMED_EVENT_TYPES: ReadonlySet<string> = new Set([
  "tutor.delta",
  "tutor.interrupted",
  "tutor.fallback",
  "moment.created",
  "moment.patch",
  "moment.slow_ready",
  "scene.degraded",
  "scene.invalid",
  "catalog.gap",
  "annotation.add",
  "interpretation.made",
  "memory.recalled",
  "review.pending",
  "voice.degraded",
  "job.completed",
]);

export function isStreamedEventType(type: string): boolean {
  return STREAMED_EVENT_TYPES.has(type);
}
