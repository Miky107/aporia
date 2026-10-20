export interface VerifiedIdentity {
  readonly userId: string;
  readonly tenant: string | undefined;
}

export interface TokenVerifier {
  /** Resolves the identity of a valid token; rejects with an Error on any invalid token. */
  verify(token: string): Promise<VerifiedIdentity>;
}
