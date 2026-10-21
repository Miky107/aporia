import { describe, expect, it } from "vitest";

import { jsonResponse } from "../../../test/fakes";
import { fetchSpy } from "../../../test/fetchSpy";
import { NOW, THREAD_ID } from "../../../test/fixtures";
import { ApiError } from "../../session/api/http";
import { attemptChallenge, getUpNext } from "./review";

const CHALLENGE_ID = "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c3a";

const CHALLENGE = {
  challengeId: CHALLENGE_ID,
  threadId: THREAD_ID,
  conceptLabel: "Riemann sums",
  frame: "problem",
  kind: "solve",
  support: "independent",
  problem: "Estimate the area under y = x² between 0 and 2 with four rectangles.",
  dueAt: NOW,
};

const OUTCOME = {
  challengeId: CHALLENGE_ID,
  reply: "Look at where each rectangle touches the curve.",
  mode: "follow_up",
  guided: null,
  nextDueAt: NOW,
};

describe("getUpNext", () => {
  it("gets the next challenge, validated", async () => {
    const body = { kind: "challenge", recall: null, challenge: CHALLENGE };
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, body));
    const next = await getUpNext(fetchImpl);
    expect(next?.challenge?.challengeId).toBe(CHALLENGE_ID);
    expect(sent).toEqual([
      { url: "/api/v1/review/up-next", method: "GET", body: undefined, credentials: "include" },
    ]);
  });

  it("resolves to null when nothing is due (204)", async () => {
    const { fetchImpl } = fetchSpy(new Response(null, { status: 204 }));
    await expect(getUpNext(fetchImpl)).resolves.toBeNull();
  });

  it("rejects a body that does not match the schema", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(200, { kind: "quiz" }));
    await expect(getUpNext(fetchImpl)).rejects.toThrow();
  });
});

describe("attemptChallenge", () => {
  it("posts the trimmed answer and how it was entered", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, OUTCOME));
    const outcome = await attemptChallenge(CHALLENGE_ID, "  about 3.75 ", "voice", fetchImpl);
    expect(outcome.reply).toBe(OUTCOME.reply);
    expect(sent).toEqual([
      {
        url: `/api/v1/challenges/${CHALLENGE_ID}/attempt`,
        method: "POST",
        body: { answer: "about 3.75", input: "voice" },
        credentials: "include",
      },
    ]);
  });

  it("refuses a blank answer before calling the API", () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, OUTCOME));
    expect(() => attemptChallenge(CHALLENGE_ID, "   ", "text", fetchImpl)).toThrow();
    expect(sent).toHaveLength(0);
  });

  it("maps a 409 to ApiError", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(409, {}));
    const error: unknown = await attemptChallenge(CHALLENGE_ID, "x", "text", fetchImpl).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409 });
  });
});
