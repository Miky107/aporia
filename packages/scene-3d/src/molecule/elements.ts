// CPK-like colours, softened to sit next to the calm material set, and covalent radii (Å) for sizing.

export interface ElementLook {
  readonly color: string;
  /** Covalent radius in ångström; drawn at `ATOM_SCALE` of it in ball-and-stick. */
  readonly radius: number;
}

export const ELEMENTS: Readonly<Record<string, ElementLook>> = {
  H: { color: "#f4f5f7", radius: 0.31 },
  He: { color: "#d9f6f6", radius: 0.28 },
  Li: { color: "#c58cf0", radius: 1.28 },
  B: { color: "#f2c2a3", radius: 0.84 },
  C: { color: "#4a5058", radius: 0.76 },
  N: { color: "#4f6fd8", radius: 0.71 },
  O: { color: "#e2574a", radius: 0.66 },
  F: { color: "#9ad97a", radius: 0.57 },
  Ne: { color: "#c3e8f2", radius: 0.58 },
  Na: { color: "#a77be0", radius: 1.66 },
  Mg: { color: "#8fd46e", radius: 1.41 },
  Al: { color: "#bfa6a6", radius: 1.21 },
  Si: { color: "#e3c39a", radius: 1.11 },
  P: { color: "#f39b3d", radius: 1.07 },
  S: { color: "#efd34a", radius: 1.05 },
  Cl: { color: "#5fcf5a", radius: 1.02 },
  Ar: { color: "#90cfe0", radius: 1.06 },
  K: { color: "#8f5cc9", radius: 2.03 },
  Ca: { color: "#7fcf68", radius: 1.76 },
  Fe: { color: "#d97a4a", radius: 1.32 },
  Cu: { color: "#c98a5a", radius: 1.32 },
  Zn: { color: "#8a8fb8", radius: 1.22 },
  Br: { color: "#a5402f", radius: 1.2 },
  I: { color: "#8a3fa0", radius: 1.39 },
};

export const UNKNOWN_ELEMENT: ElementLook = { color: "#d87ad8", radius: 0.8 };

/** Ball radius relative to the covalent radius. */
export const ATOM_SCALE = 0.42;

export const BOND_RADIUS = 0.075;
/** Gap between the parallel sticks of a double / triple bond. */
export const BOND_GAP = 0.16;

/** O(1) Element symbol (any case) → look. */
export function elementLook(symbol: string): ElementLook {
  const key =
    symbol.length > 1
      ? `${symbol.charAt(0).toUpperCase()}${symbol.slice(1).toLowerCase()}`
      : symbol.toUpperCase();
  return ELEMENTS[key] ?? UNKNOWN_ELEMENT;
}

/** Drawn radius of one atom. */
export const atomRadius = (symbol: string, scale = 1): number =>
  elementLook(symbol).radius * ATOM_SCALE * scale;
