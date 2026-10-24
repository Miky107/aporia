/** Freeze owned snapshots once. Shared immutable geometry is skipped on later frames. */
export function immutable<T>(value: T): T {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return value;
  Object.freeze(value);
  Object.values(value).forEach((child: unknown) => {
    immutable(child);
  });
  return value;
}
