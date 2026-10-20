import { describe, expect, it } from "vitest";
import { GoldenSessionSchema } from "./session-schema";
import { checkTurn } from "./turn-check";
import { viewOf, type TurnView } from "./turn-view";

const view = (over: Partial<TurnView>): TurnView => ({ ...viewOf([]), ...over });

const session = GoldenSessionSchema.parse({
  id: "hedge-voice",
  turns: [
    { user: "I think it goes up", expect: { move: "elicit_prediction" }, graders: ["field-match"] },
    { user: "what if I double n" },
  ],
});

describe("checkTurn", () => {
  it("names the check after the session and the one-based turn number", () => {
    const turn = session.turns[1];
    expect(turn).toBeDefined();
    if (turn === undefined) {
      return;
    }
    expect(checkTurn(session.id, 1, turn, view({})).id).toBe("hedge-voice#turn-2");
  });

  it("grades the turn output against the turn expectations", () => {
    const turn = session.turns[0];
    if (turn === undefined) {
      throw new Error("fixture turn missing");
    }
    expect(checkTurn(session.id, 0, turn, view({ move: "elicit_prediction" })).pass).toBe(true);
    expect(checkTurn(session.id, 0, turn, view({ move: "hint" })).pass).toBe(false);
  });
});
