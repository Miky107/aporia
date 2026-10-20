export interface SecretStore {
  /** Resolves a secret reference (e.g. `env:ANTHROPIC_API_KEY`, BYOK key id) to its value. */
  get(ref: string): Promise<string | undefined>;
}
