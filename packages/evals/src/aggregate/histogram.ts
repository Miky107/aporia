/** Relative bucket width: quantiles are exact to within about 2.5 percent. */
const GROWTH = 1.05;
const LOG_GROWTH = Math.log(GROWTH);

export interface Histogram {
  record(value: number): void;
  /** Upper bound of the bucket holding the q-quantile (q in [0, 1]); undefined when empty. */
  quantile(q: number): number | undefined;
  readonly count: number;
}

/** Log-bucket histogram: O(1) record, O(buckets) quantile, memory independent of the number of samples. */
export function createHistogram(): Histogram {
  const buckets = new Map<number, number>();
  let count = 0;
  return {
    record(value: number): void {
      const index = value <= 0 ? 0 : Math.ceil(Math.log(value) / LOG_GROWTH) + 1;
      buckets.set(index, (buckets.get(index) ?? 0) + 1);
      count += 1;
    },
    quantile(q: number): number | undefined {
      return count === 0 ? undefined : quantileOf(buckets, count, q);
    },
    get count(): number {
      return count;
    },
  };
}

function quantileOf(buckets: ReadonlyMap<number, number>, count: number, q: number): number {
  const target = Math.max(1, Math.ceil(q * count));
  let seen = 0;
  for (const index of [...buckets.keys()].sort((a, b) => a - b)) {
    seen += buckets.get(index) ?? 0;
    if (seen >= target) {
      return upperBound(index);
    }
  }
  return 0;
}

function upperBound(index: number): number {
  return index === 0 ? 0 : Math.pow(GROWTH, index - 1);
}
