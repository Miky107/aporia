import { describe, expect, it } from "vitest";
import { GoldenSessionSchema } from "./session-schema";
import { checkTurn } from "./turn-check";

const session = GoldenSessionSchema.parse({
  id: "hedge-voice",
  turns: [
    { user: "creo que sube", expect: { intent: "prediction" }, graders: ["field-match"] },
    { user: "y si duplico n" },
  ],
});

describe("checkTurn", () => {
  it("names the check after the session and the one-based turn number", () => {
    const turn = session.turns[1];
    expect(turn).toBeDefined();
    if (turn === undefined) {
      return;
    }
    expect(checkTurn(session.id, 1, turn, {}).id).toBe("hedge-voice#turn-2");
  });

  it("grades the turn output against the turn expectations", () => {
    const turn = session.turns[0];
    if (turn === undefined) {
      throw new Error("fixture turn missing");
    }
    expect(checkTurn(session.id, 0, turn, { intent: "prediction" }).pass).toBe(true);
    expect(checkTurn(session.id, 0, turn, { intent: "question" }).pass).toBe(false);
  });
});
