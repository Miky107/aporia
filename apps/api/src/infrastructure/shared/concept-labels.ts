import { CurriculumVersionSchema } from "@aporia/core/generated";
import type { ChallengeTrack } from "../../domain/challenge/challenge-track.js";
import type { ChallengeStore } from "../../ports/challenges.js";
import type { ConceptReader } from "../../ports/concepts.js";
import type { CurriculumStore } from "../../ports/curriculum.js";

/** Key prefix of the tracks an older sync opened on an unnamed moment, labelled with the figure title: not a concept. */
const UNNAMED_PREFIX = "moment:";

export interface ConceptLabelDeps {
  readonly curriculum: CurriculumStore;
  readonly challenges: ChallengeStore;
  /** An explicit moment-to-concept link, where the backend stores one. */
  readonly linked?: (ownerId: string, momentId: string) => string | null;
}

function named(track: ChallengeTrack): boolean {
  return !track.conceptKey.startsWith(UNNAMED_PREFIX) && track.conceptLabel.length > 0;
}

async function curriculumTitle(
  curriculum: CurriculumStore,
  ownerId: string,
  threadId: string,
  key: string,
): Promise<string | null> {
  const stored = await curriculum.latest(ownerId, threadId);
  if (stored === null) return null;
  const compiled = CurriculumVersionSchema.shape.compiled.parse(stored.compiled);
  return compiled.concepts.find((concept) => concept.key === key)?.title ?? null;
}

/**
 * Real concept labels, the same in memory and db: the curriculum title of a key, else the label a stored track carries
 * (the name the challenge sync gave the concept the moment teaches). A moment's concept is its explicit link, else the
 * track opened on it. Nothing here returns a figure title.
 */
export function createConceptLabelReader(deps: ConceptLabelDeps): ConceptReader {
  return {
    conceptForMoment: async (ownerId, momentId) => {
      const linked = deps.linked?.(ownerId, momentId) ?? null;
      if (linked !== null) return linked;
      const tracks = await deps.challenges.list(ownerId);
      return (
        tracks.find((track) => track.momentId === momentId && named(track))?.conceptLabel ?? null
      );
    },
    labelFor: async (ownerId, threadId, conceptKey) => {
      const title = await curriculumTitle(deps.curriculum, ownerId, threadId, conceptKey);
      if (title !== null) return title;
      const tracks = await deps.challenges.list(ownerId);
      const track = tracks.find(
        (item) => item.threadId === threadId && item.conceptKey === conceptKey && named(item),
      );
      return track?.conceptLabel ?? null;
    },
  };
}
