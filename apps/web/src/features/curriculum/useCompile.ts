import { useRef, useState } from "react";

import { usePolling } from "../../lib/usePolling";
import { cancelJob, getJob, requestCompile } from "./api";
import type { Job } from "./api";

export type CompileState =
  | { readonly kind: "idle" }
  | { readonly kind: "starting" }
  | { readonly kind: "startError" }
  | { readonly kind: "running"; readonly job: Job }
  | { readonly kind: "cancelling"; readonly job: Job }
  | { readonly kind: "succeeded" }
  | { readonly kind: "failed" }
  | { readonly kind: "cancelled" };

export interface CompileControl {
  readonly state: CompileState;
  readonly start: () => void;
  readonly cancel: () => void;
}

export interface CompileOptions {
  readonly onSucceeded: () => void;
  readonly intervalMs?: number;
}

/** Where a job reported by the server leaves the compile; a pending job keeps the current phase. */
export function compileStateFor(job: Job, pending: "running" | "cancelling"): CompileState {
  switch (job.status) {
    case "succeeded":
      return { kind: "succeeded" };
    case "failed":
      return { kind: "failed" };
    case "cancelled":
      return { kind: "cancelled" };
    default:
      return { kind: pending, job };
  }
}

/** Starts the curriculum.compile job for a thread, polls it until it settles and cancels it on request. */
export function useCompile(threadId: string | null, options: CompileOptions): CompileControl {
  const [state, setState] = useState<CompileState>({ kind: "idle" });
  // The phase a poll reads after its request comes back; it follows every change at once, not only the next render.
  const current = useRef(state);
  const set = (next: CompileState): void => {
    current.current = next;
    setState(next);
  };
  const onSucceeded = useRef(options.onSucceeded);
  onSucceeded.current = options.onSucceeded;

  // A poll and a cancel can both report the end of the same job; only the first one counts.
  const settled = useRef(false);
  const apply = (next: CompileState): void => {
    if (settled.current) {
      return;
    }
    settled.current =
      next.kind === "succeeded" || next.kind === "failed" || next.kind === "cancelled";
    set(next);
    if (next.kind === "succeeded") {
      onSucceeded.current();
    }
  };

  const start = (): void => {
    if (threadId === null) {
      return;
    }
    settled.current = false;
    set({ kind: "starting" });
    requestCompile(threadId).then(
      (job) => {
        apply(compileStateFor(job, "running"));
      },
      () => {
        set({ kind: "startError" });
      },
    );
  };

  const pollingJob = activeJob(state);
  usePolling(() => pollOnce(current, apply), pollingJob !== null, options.intervalMs);

  const cancel = (): void => {
    if (state.kind !== "running") {
      return;
    }
    const { job } = state;
    set({ kind: "cancelling", job });
    settleCancel(job).then(apply, () => {
      if (!settled.current) {
        set({ kind: "running", job });
      }
    });
  };

  return { state, start, cancel };
}

/** DELETE answers 202 with the job, or 409 when it already finished: then the job itself says how it ended. */
async function settleCancel(job: Job): Promise<CompileState> {
  const cancelled = await cancelJob(job.id);
  const settled = cancelled ?? (await getJob(job.id));
  return compileStateFor(settled, "cancelling");
}

/** One poll; a cancel may start or fail while the request is out, so the phase is read again after it. */
async function pollOnce(
  current: { readonly current: CompileState },
  apply: (next: CompileState) => void,
): Promise<void> {
  const phase = current.current;
  if (phase.kind !== "running" && phase.kind !== "cancelling") {
    return;
  }
  const job = await getJob(phase.job.id);
  const now = current.current;
  if (now.kind === "running" || now.kind === "cancelling") {
    apply(compileStateFor(job, now.kind));
  }
}

function activeJob(state: CompileState): Job | null {
  return state.kind === "running" || state.kind === "cancelling" ? state.job : null;
}
