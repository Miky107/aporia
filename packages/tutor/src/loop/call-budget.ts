/** Model calls a turn may start (R-07: 6, each task 1 + 1 repair). Calls inside the runtime (retries) are not counted. */
export class CallBudget {
  private used = 0;

  constructor(private readonly max: number) {}

  take(): boolean {
    if (this.used >= this.max) return false;
    this.used += 1;
    return true;
  }

  get calls(): number {
    return this.used;
  }
}
