/** Fixed-step trajectory of a `model.simulation`: one equal-length series per observed name (`t` included). */
export interface Trajectory {
  /** Number of integration steps taken; every series has `steps + 1` points (index 0 is the initial state). */
  readonly steps: number;
  readonly series: Readonly<Record<string, Float64Array>>;
}
