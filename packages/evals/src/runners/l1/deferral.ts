import { isDeferredGrader, type DeferredGraderId, type GraderId, type ImplementedGraderId } from "../../graders/ids";

export interface GraderPartition {
  readonly runnable: ImplementedGraderId[];
  readonly deferred: DeferredGraderId[];
}

/** Splits a case's graders into the ones that run now and the ones registered but not implemented yet. */
export function partitionGraders(graders: readonly GraderId[]): GraderPartition {
  const runnable: ImplementedGraderId[] = [];
  const deferred: DeferredGraderId[] = [];
  for (const grader of graders) {
    if (isDeferredGrader(grader)) {
      deferred.push(grader);
    } else {
      runnable.push(grader);
    }
  }
  return { runnable, deferred };
}

/** The note recorded once per case that lists deferred graders. Never a failure. */
export function deferredNote(caseId: string, deferred: readonly DeferredGraderId[]): string {
  return `deferred grader(s) ${deferred.join(", ")} not implemented yet: ${caseId}`;
}
