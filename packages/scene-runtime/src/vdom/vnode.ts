export type AttrValue = string | number;
export type Attrs = Readonly<Record<string, AttrValue>>;
export type AttrInput = Readonly<Record<string, AttrValue | undefined>>;
export type VChild = VNode | string;

/** Virtual SVG element: plain data, painted by React or by `toSvgString`. */
export interface VNode {
  readonly tag: string;
  readonly attrs: Attrs;
  readonly children: readonly VChild[];
}

export const round = (n: number): number => Math.round(n * 100) / 100;

function normalize(name: string, value: AttrValue): AttrValue {
  if (typeof value !== "number") return value;
  if (!Number.isFinite(value)) throw new Error(`attribute ${name} is not a finite number`);
  return round(value);
}

/** Builds a node: numbers are rounded to 2 decimals, undefined attributes are dropped, NaN throws. */
export function h(tag: string, attrs: AttrInput = {}, children: readonly VChild[] = []): VNode {
  const entries = Object.entries(attrs).flatMap(([k, v]): [string, AttrValue][] =>
    v === undefined ? [] : [[k, normalize(k, v)]],
  );
  return { tag, attrs: Object.fromEntries(entries), children };
}
