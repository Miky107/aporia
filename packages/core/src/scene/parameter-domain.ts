/** The model owns the step grid; a gesture may crop its range without moving its origin. */
export interface ParameterDomain {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly origin?: number;
}
export function intersectParameterDomain(
  model: ParameterDomain,
  bounds: Pick<ParameterDomain, "min" | "max">,
): ParameterDomain {
  const domain = {
    ...model,
    origin: model.origin ?? model.min,
    min: Math.max(model.min, bounds.min),
    max: Math.min(model.max, bounds.max),
  };
  const grid = gridOf(domain);
  return grid
    ? { ...domain, min: gridValue(grid.first, domain), max: gridValue(grid.last, domain) }
    : domain;
}
/** O(1) Nearest legal stop, including cropped endpoints; continuous domains only clamp. */
export function snapParameter(value: number, domain: ParameterDomain): number {
  if (!Number.isFinite(value)) throw new Error("parameter value must be finite");
  const grid = gridOf(domain);
  if (!grid) return Math.min(domain.max, Math.max(domain.min, value));
  const index = Math.max(
    grid.first,
    Math.min(grid.last, Math.round((value - grid.origin) / domain.step)),
  );
  return gridValue(index, domain);
}
function gridOf(
  domain: ParameterDomain,
): { origin: number; first: number; last: number } | undefined {
  const { min, max, step } = domain,
    origin = domain.origin ?? min;
  if (![min, max, step, origin].every(Number.isFinite) || min > max || step < 0)
    throw new Error("empty parameter range or invalid numeric bounds");
  if (step === 0) return undefined;
  const nearFirst = integerBound((min - origin) / step, Math.ceil),
    nearLast = integerBound((max - origin) / step, Math.floor);
  assertGridPrecision(nearFirst, nearLast);
  const first = nearFirst + (gridValue(nearFirst, domain) < min ? 1 : 0),
    last = nearLast - (gridValue(nearLast, domain) > max ? 1 : 0);
  assertGridPrecision(first, last);
  if (first > last) throw new Error("empty parameter range: no legal grid stop");
  assertGridBounds(domain, first, last);
  return { origin, first, last };
}
function assertGridBounds(domain: ParameterDomain, first: number, last: number): void {
  const lo = gridValue(first, domain),
    hi = gridValue(last, domain);
  if (![lo, hi].every(Number.isFinite) || lo < domain.min || hi > domain.max)
    throw new Error("parameter grid exceeds numeric precision");
}
function assertGridPrecision(first: number, last: number): void {
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last))
    throw new Error("parameter grid exceeds numeric precision");
}
function gridValue(index: number, domain: ParameterDomain): number {
  const origin = domain.origin ?? domain.min,
    raw = origin + index * domain.step;
  const precision = Math.max(decimalPlaces(origin), decimalPlaces(domain.step));
  return precision <= 100 ? Number(raw.toFixed(precision)) : raw;
}
function decimalPlaces(value: number): number {
  const [mantissa = "", exponent = "0"] = String(value).split("e");
  return Math.max(0, (mantissa.split(".")[1]?.length ?? 0) - Number(exponent));
}
/** A default UI step must include the authored initial value rather than quantizing it on mount. */
export function defaultParameterStep(min: number, max: number, init: number): number {
  const span = max - min;
  if (!(span > 0) || ![min, max, init].every(Number.isFinite)) return 0;
  let step = Number((span / 100).toPrecision(12));
  for (let i = 0; i < 12; i += 1) {
    const index = (init - min) / step;
    if (Math.abs(index - Math.round(index)) < 1e-8) return step;
    const decimal = 10 ** Math.floor(Math.log10(step));
    step = decimal === step ? step / 10 : decimal;
  }
  return 0;
}

function integerBound(value: number, bound: (value: number) => number): number {
  const nearest = Math.round(value),
    roundoff = Number.EPSILON * Math.max(1, Math.abs(value)) * 2;
  return Math.abs(value - nearest) <= roundoff ? nearest : bound(value);
}
