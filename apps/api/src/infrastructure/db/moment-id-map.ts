/**
 * Public (tutor) moment id <-> db moment id. The db generates its own ids, so the id the tutor minted is
 * remembered here. In-process only: after a restart the map is empty and ids are treated as db ids.
 */
export interface MomentIdMap {
  link(publicId: string, dbId: string): void;
  has(publicId: string): boolean;
  /** Db id of a public id; undefined when unmapped. */
  toDb(publicId: string): string | undefined;
  /** Public id of a db id; undefined when unmapped. */
  toPublic(dbId: string): string | undefined;
}

export function createMomentIdMap(): MomentIdMap {
  const toDbMap = new Map<string, string>();
  const toPublicMap = new Map<string, string>();
  return {
    link: (publicId, dbId) => {
      toDbMap.set(publicId, dbId);
      toPublicMap.set(dbId, publicId);
    },
    has: (publicId) => toDbMap.has(publicId),
    toDb: (publicId) => toDbMap.get(publicId),
    toPublic: (dbId) => toPublicMap.get(dbId),
  };
}
