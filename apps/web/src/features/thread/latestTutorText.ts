import type { ThreadItem, TutorItem } from "./threadTypes";

/**
 * The newest finished tutor turn that has text. The live region shows it, so a screen
 * reader announces each finished turn once and never the text still streaming.
 */
export function latestFinishedTutor(items: readonly ThreadItem[]): TutorItem | null {
  const finished = items.findLast(
    (item): item is TutorItem => item.kind === "tutor" && item.done && item.text.trim() !== "",
  );
  return finished ?? null;
}
