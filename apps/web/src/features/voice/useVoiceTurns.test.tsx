import { describe, expect, it } from "vitest";

import type { ThreadItem } from "../thread/threadTypes";
import { replyTo } from "./useVoiceTurns";

function tutor(id: string, text: string, done: boolean): ThreadItem {
  return {
    kind: "tutor",
    id,
    turnId: id,
    text,
    figureIds: [],
    done,
    reason: null,
    notes: [],
    memory: null,
  };
}
const learner: ThreadItem = {
  kind: "learner",
  id: "l1",
  text: "hola",
  fromMomentId: null,
  role: "message",
};

describe("replyTo", () => {
  it("is the first tutor turn beyond those that existed when the voice turn was sent", () => {
    const items = [learner, tutor("t1", "uno", true), learner, tutor("t2", "dos", false)];
    expect(replyTo(items, 1)?.id).toBe("t2");
  });

  it("is null until the tutor starts answering", () => {
    expect(replyTo([learner, tutor("t1", "uno", true), learner], 1)).toBeNull();
  });
});
