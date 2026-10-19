export class EntityNotFoundError extends Error {
  constructor(entity: string) {
    super(`${entity} not found or not visible to this learner`);
    this.name = "EntityNotFoundError";
  }
}

export function firstOrNull<T>(rows: readonly T[]): T | null {
  return rows[0] ?? null;
}

export function requireRow<T>(rows: readonly T[], entity: string): T {
  const row = rows[0];
  if (row === undefined) {
    throw new EntityNotFoundError(entity);
  }
  return row;
}
