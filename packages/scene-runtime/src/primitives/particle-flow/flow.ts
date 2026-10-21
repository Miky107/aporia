/** The fields the primitive draws: `rotation` circulates around the origin, `uniform` pushes along x. */
export const FIELDS = ["rotation", "uniform"] as const;
export type FieldKind = (typeof FIELDS)[number];

/** x component of the field at height `y`: `rotation` gives -strength * y, `uniform` gives strength. Pure and total on finite inputs. */
export function flowX(kind: FieldKind, y: number, strength: number): number {
  return kind === "rotation" ? -y * strength : strength;
}

/** y component of the field at abscissa `x`: `rotation` gives strength * x, `uniform` gives 0. Pure and total on finite inputs. */
export function flowY(kind: FieldKind, x: number, strength: number): number {
  return kind === "rotation" ? x * strength : 0;
}
