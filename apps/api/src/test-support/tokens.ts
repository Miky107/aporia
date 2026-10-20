import { SignJWT } from "jose";
import { DEV_JWT_SECRET } from "../config.js";

export const TEST_AUDIENCE = "aporia-api";
export const TEST_ISSUER = "aporia";
export const TEST_TENANT_CLAIM = "tenant";
export const TEST_USER_ID = "learner-1";

export interface MintOverrides {
  readonly sub?: string;
  readonly aud?: string;
  readonly iss?: string;
  readonly tenant?: string;
  /** jose time expression ("1h", "-1h") or absolute epoch seconds. */
  readonly expiresIn?: string | number;
  readonly secret?: string;
}

/** Mints an HS256 token; defaults to a valid one for DEV_JWT_SECRET. */
export async function mintToken(overrides: MintOverrides = {}): Promise<string> {
  const secret = new TextEncoder().encode(overrides.secret ?? DEV_JWT_SECRET);
  const claims = overrides.tenant === undefined ? {} : { [TEST_TENANT_CLAIM]: overrides.tenant };
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(overrides.sub ?? TEST_USER_ID)
    .setAudience(overrides.aud ?? TEST_AUDIENCE)
    .setIssuer(overrides.iss ?? TEST_ISSUER)
    .setIssuedAt()
    .setExpirationTime(overrides.expiresIn ?? "1h")
    .sign(secret);
}
