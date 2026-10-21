/** Blob keys are single path segments: letters, digits, dots, dashes and underscores, never "..". */
const BLOB_KEY = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u;

export function assertBlobKey(key: string): void {
  if (!BLOB_KEY.test(key) || key.includes("..")) throw new Error("blob key is not allowed");
}
