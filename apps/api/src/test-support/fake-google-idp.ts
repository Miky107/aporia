// Google signing keys for OAuth tests (ADR-037 section 6). An RSA-2048 key pair is generated with WebCrypto at test time,
// id_tokens are signed RS256 with it, and the public half is published as a JWKS body. Nothing touches the network.
export const FAKE_GOOGLE_KID = "fake-google-kid";

export interface GoogleSigningKey {
  readonly kid: string;
  readonly privateKey: CryptoKey;
  readonly publicJwk: Readonly<Record<string, unknown>>;
}

const RSA_ALGORITHM = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } as const;

export async function createGoogleSigningKey(kid: string): Promise<GoogleSigningKey> {
  const pair = await crypto.subtle.generateKey(
    { ...RSA_ALGORITHM, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ["sign", "verify"],
  );
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  return { kid, privateKey: pair.privateKey, publicJwk: { ...jwk, kid, alg: "RS256", use: "sig" } };
}

export function jwksBody(keys: readonly GoogleSigningKey[]): string {
  return JSON.stringify({ keys: keys.map((key) => key.publicJwk) });
}

/** Compact RS256 token (RFC 7515 section 3.1) with the kid the key publishes. */
export function signIdToken(
  key: GoogleSigningKey,
  claims: Readonly<Record<string, unknown>>,
): Promise<string> {
  return signCompact(key.privateKey, { alg: "RS256", typ: "JWT", kid: key.kid }, claims);
}

export async function signCompact(
  privateKey: CryptoKey,
  header: Readonly<Record<string, unknown>>,
  claims: Readonly<Record<string, unknown>>,
): Promise<string> {
  const signingInput = `${encodeSegment(header)}.${encodeSegment(claims)}`;
  const signature = await crypto.subtle.sign(
    RSA_ALGORITHM,
    privateKey,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${Buffer.from(signature).toString("base64url")}`;
}

export function encodeSegment(value: unknown): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}
