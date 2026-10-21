import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { THREAD_ID } from "../../test/fixtures";
import { ApiError } from "../session/api/http";
import { ReviewPage } from "./ReviewPage";

const api = vi.hoisted(() => ({
  getUpNext: vi.fn(),
  answerReview: vi.fn(),
  attemptChallenge: vi.fn(),
  getReviewSummary: vi.fn(),
  getReviewPage: vi.fn(),
}));

vi.mock("./api/review", () => api);

// Dictation without audio: pressing "Dictate" hears one fixed sentence.
vi.mock("./useDictation", () => ({
  useDictation: ({ onText }: { readonly onText: (text: string) => void }) => ({
    state: "idle",
    error: null,
    toggle: () => {
      onText("about three point seven five");
    },
  }),
}));

const CHALLENGE_ID = "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c3a";
const LATER = "2099-01-01T00:00:00Z";
const PROBLEM = "Estimate the area under y = x² between 0 and 2 with four rectangles.";
const REPLY = "Look at where each rectangle touches the curve.";

type Frame = "problem" | "design_constraint" | "test_design" | "fault_diagnosis";

function challenge(frame: Frame = "problem", id = CHALLENGE_ID) {
  return {
    challengeId: id,
    threadId: THREAD_ID,
    conceptLabel: "Riemann sums",
    frame,
    kind: "solve",
    support: "independent",
    problem: PROBLEM,
    dueAt: "2020-01-01T00:00:00Z",
  };
}

function upNext(item: ReturnType<typeof challenge>) {
  return { kind: "challenge", recall: null, challenge: item };
}

type Guided = { conceptLabel: string; threadId: string } | null;

function outcome(mode: "clarify" | "follow_up" | "move_on", guided: Guided = null) {
  return { challengeId: CHALLENGE_ID, reply: REPLY, mode, guided, nextDueAt: LATER };
}

const FIELD = "How you would go about it";
const SEND = "Share your thinking";

async function attempt(text: string): Promise<void> {
  await userEvent.type(await screen.findByLabelText(FIELD), text);
  await userEvent.click(screen.getByRole("button", { name: SEND }));
}

beforeEach(() => {
  vi.clearAllMocks();
  api.getReviewPage.mockResolvedValue({ items: [], nextCursor: null });
  api.getReviewSummary.mockResolvedValue({ dueCount: 0, challengeDueCount: 0, nextDueAt: null });
});

describe("ReviewPage challenge", () => {
  it("shows the concept, a lead line for the frame and the problem as prose, with no hint", async () => {
    api.getUpNext.mockResolvedValue(upNext(challenge("fault_diagnosis")));
    render(<ReviewPage />);
    expect(await screen.findByRole("heading", { name: "Find the fault" })).toBeInTheDocument();
    expect(screen.getByText("A challenge on Riemann sums")).toBeInTheDocument();
    expect(screen.getByText(PROBLEM)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /hint/i })).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("sends typed words as text and shows Aporia's reply without a verdict", async () => {
    api.getUpNext.mockResolvedValue(upNext(challenge()));
    api.attemptChallenge.mockResolvedValue(outcome("follow_up"));
    render(<ReviewPage />);
    await attempt("about 3.75");
    expect(api.attemptChallenge).toHaveBeenCalledWith(CHALLENGE_ID, "about 3.75", "text");
    expect(await screen.findByText(REPLY)).toBeInTheDocument();
    expect(screen.getByText("about 3.75")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Reopen/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Continue" })).toHaveFocus();
    expect(document.body.textContent).not.toMatch(
      /correct|incorrect|wrong|right answer|score|points|streak|%|submit/i,
    );
  });

  it("sends dictated words as voice input", async () => {
    api.getUpNext.mockResolvedValue(upNext(challenge()));
    api.attemptChallenge.mockResolvedValue(outcome("follow_up"));
    render(<ReviewPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Dictate" }));
    expect(screen.getByLabelText(FIELD)).toHaveValue("about three point seven five");
    await userEvent.click(screen.getByRole("button", { name: SEND }));
    expect(api.attemptChallenge).toHaveBeenCalledWith(
      CHALLENGE_ID,
      "about three point seven five",
      "voice",
    );
  });
});

describe("ReviewPage challenge guidance", () => {
  it("offers to reopen the concept together only when the reply is guided", async () => {
    api.getUpNext.mockResolvedValue(upNext(challenge()));
    api.attemptChallenge.mockResolvedValue(
      outcome("move_on", { conceptLabel: "Riemann sums", threadId: THREAD_ID }),
    );
    render(<ReviewPage />);
    await attempt("I am not sure where to start");
    expect(
      await screen.findByRole("link", { name: "Reopen Riemann sums together" }),
    ).toHaveAttribute("href", `/?thread=${THREAD_ID}`);
  });
});

describe("ReviewPage challenge follow-through", () => {
  it("keeps the answer box open for one more try after a clarifying reply", async () => {
    api.getUpNext.mockResolvedValue(upNext(challenge()));
    api.attemptChallenge
      .mockResolvedValueOnce(outcome("clarify"))
      .mockResolvedValueOnce(outcome("follow_up"));
    render(<ReviewPage />);
    await attempt("rectangles");
    expect(await screen.findByText(REPLY)).toBeInTheDocument();
    expect(screen.getByText("One question before going on")).toBeInTheDocument();
    const field = screen.getByLabelText(FIELD);
    expect(field).toHaveValue("");
    await waitFor(() => {
      expect(field).toHaveFocus();
    });
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    await attempt("right endpoints, so 3.75");
    expect(api.attemptChallenge).toHaveBeenLastCalledWith(
      CHALLENGE_ID,
      "right endpoints, so 3.75",
      "text",
    );
    expect(await screen.findByRole("button", { name: "Continue" })).toBeInTheDocument();
  });

  it("continues to whatever is up next", async () => {
    api.getUpNext
      .mockResolvedValueOnce(upNext(challenge()))
      .mockResolvedValueOnce(
        upNext(challenge("design_constraint", "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c3b")),
      );
    api.attemptChallenge.mockResolvedValue(outcome("follow_up"));
    render(<ReviewPage />);
    await attempt("about 3.75");
    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));
    const next = await screen.findByRole("heading", { name: "A design brief" });
    await waitFor(() => {
      expect(next).toHaveFocus();
    });
  });

  it("keeps the words and explains a challenge that is not ready", async () => {
    api.getUpNext.mockResolvedValue(upNext(challenge()));
    api.attemptChallenge.mockRejectedValue(
      new ApiError(409, "/challenges/x/attempt", { code: "not-prepared", retryAfterSeconds: null }),
    );
    render(<ReviewPage />);
    await attempt("my words");
    expect(await screen.findByRole("alert")).toHaveTextContent("This challenge is not ready yet.");
    expect(screen.getByLabelText(FIELD)).toHaveValue("my words");
  });
});
