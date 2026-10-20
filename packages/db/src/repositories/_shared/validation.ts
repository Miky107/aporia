// Length limits from contracts/schemas (thread.title, moment.title, moment.pinnedName).
export const LIMITS = {
  threadTitle: 80,
  momentTitle: 80,
  pinnedName: 60,
  // Hard cap on any list a repository returns without keyset pagination.
  listPage: 200,
} as const;

export function assertMaxLength(value: string, max: number, field: string): string {
  if (value.length > max) {
    throw new RangeError(`${field} must be at most ${String(max)} characters`);
  }
  return value;
}
