import { createHash } from "node:crypto";

// Fixed namespace shared with packages/db (changing it would change every derived id).
export const GRAPH_NAMESPACE = "6f1b6d0e-35c2-4f3a-9a52-1c7f0a9d8e41";

function uuidBytes(uuid: string): Buffer {
  return Buffer.from(uuid.replace(/-/g, ""), "hex");
}

// RFC 4122 version 5 (SHA-1) UUID.
export function uuidv5(name: string, namespace: string = GRAPH_NAMESPACE): string {
  const bytes = createHash("sha1").update(uuidBytes(namespace)).update(name).digest().subarray(0, 16);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x50;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// R-10 section 2.6: ids are uuidv5(source_event_id, ordinal), so replaying an event recreates identical rows.
export function nodeId(sourceEventId: string, ordinal: number): string {
  return uuidv5(`${sourceEventId}:${String(ordinal)}`);
}
