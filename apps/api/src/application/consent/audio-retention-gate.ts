import type { AudioRetentionGate } from "../../ports/audio-retention.js";
import { isGranted, type ConsentPolicy } from "../../ports/consent.js";

/**
 * Voice audio may be stored only while the learner grants `voice_audio_retention`.
 * A failure to read consent rejects the promise, so the caller stores nothing.
 */
export function createAudioRetentionGate(policy: ConsentPolicy): AudioRetentionGate {
  return {
    allowStore: async (userId) => isGranted(await policy.latest(userId), "voice_audio_retention"),
  };
}
