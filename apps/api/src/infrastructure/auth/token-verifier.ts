import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from "jose";
import type { TokenVerifier, VerifiedIdentity } from "../../ports/auth.js";

export interface TokenVerifierOptions {
  readonly audience: string;
  readonly issuer: string;
  readonly tenantClaim: string;
  readonly jwksUrl?: string;
  readonly secret?: string;
  readonly keys?: JWTVerifyGetKey;
}

const CLOCK_TOLERANCE_SECONDS = 5;

type KeySource =
  | { readonly key: Uint8Array; readonly algorithms: string[] }
  | { readonly getKey: JWTVerifyGetKey; readonly algorithms: string[] };

function resolveKeySource(options: TokenVerifierOptions): KeySource {
  if (options.keys !== undefined) return { getKey: options.keys, algorithms: ["RS256"] };
  if (options.jwksUrl !== undefined) {
    return { getKey: createRemoteJWKSet(new URL(options.jwksUrl)), algorithms: ["RS256"] };
  }
  if (options.secret !== undefined) {
    return { key: new TextEncoder().encode(options.secret), algorithms: ["HS256"] };
  }
  throw new Error("Token verifier requires a secret, a JWKS URL or a key set");
}

function toIdentity(payload: JWTPayload, tenantClaim: string): VerifiedIdentity {
  if (typeof payload.sub !== "string" || payload.sub.length === 0) {
    throw new Error("Token has no subject");
  }
  const tenant = payload[tenantClaim];
  return { userId: payload.sub, tenant: typeof tenant === "string" ? tenant : undefined };
}

export function createTokenVerifier(options: TokenVerifierOptions): TokenVerifier {
  const source = resolveKeySource(options);
  const verifyOptions = {
    audience: options.audience,
    issuer: options.issuer,
    algorithms: source.algorithms,
    clockTolerance: CLOCK_TOLERANCE_SECONDS,
  };
  return {
    async verify(token) {
      const { payload } =
        "key" in source
          ? await jwtVerify(token, source.key, verifyOptions)
          : await jwtVerify(token, source.getKey, verifyOptions);
      return toIdentity(payload, options.tenantClaim);
    },
  };
}
