/** Gate for storing voice audio (ADR-025). Audio is kept only while `voice_audio_retention` is granted. */
export interface AudioRetentionGate {
  /** Resolves true only when the learner currently grants `voice_audio_retention`. Rejects when consent cannot be read, so the caller stores nothing. */
  allowStore(userId: string): Promise<boolean>;
}
