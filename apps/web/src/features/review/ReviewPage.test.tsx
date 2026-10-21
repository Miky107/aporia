import { render, screen, waitFor, within } from "@testing-library/react";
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

const PAST = "2020-01-01T00:00:00Z";
const LATER = "2099-01-01T00:00:00Z";

function prompt(n: number) {
  return {
    itemId: `0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2${String(n)}`,
    momentId: "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2f",
    conceptLabel: `Concept ${String(n)}`,
    text: `Prompt number ${String(n)}?`,
    dueAt: PAST,
  };
}

function recall(item: ReturnType<typeof prompt>) {
  return { kind: "recall", recall: item, challenge: null };
}

function reply(mode: "clarify" | "follow_up" | "move_on", nextDueAt: string) {
  return {
    itemId: prompt(1).itemId,
    mode,
    nextDueAt,
    reply: "Look at what the rectangles do as they narrow.",
  };
}

async function answer(text: string): Promise<void> {
  await userEvent.type(await screen.findByLabelText("Your answer"), text);
  await userEvent.click(screen.getByRole("button", { name: "Send answer" }));
}

function resetApi(): void {
  vi.clearAllMocks();
  api.getReviewPage.mockResolvedValue({ items: [], nextCursor: null });
  api.getReviewSummary.mockResolvedValue({ dueCount: 0, challengeDueCount: 0, nextDueAt: null });
}

describe("ReviewPage", () => {
  beforeEach(resetApi);

  it("shows a calm none-due state with the next due date", async () => {
    api.getUpNext.mockResolvedValue(null);
    api.getReviewSummary.mockResolvedValue({ dueCount: 0, challengeDueCount: 0, nextDueAt: LATER });
    render(<ReviewPage />);
    expect(await screen.findByText("Nothing to bring back right now.")).toBeInTheDocument();
    expect(screen.getByText(/The next prompt returns on/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the conversation" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("invites action when nothing is scheduled at all", async () => {
    api.getUpNext.mockResolvedValue(null);
    render(<ReviewPage />);
    expect(await screen.findByText(/Prompts appear here/)).toBeInTheDocument();
  });

  it("keeps the same prompt for a clarifying question, and keeps the question in view while answering", async () => {
    api.getUpNext.mockResolvedValue(recall(prompt(1)));
    api.answerReview.mockResolvedValue(reply("clarify", PAST));
    render(<ReviewPage />);
    expect(await screen.findByRole("heading", { name: "Prompt number 1?" })).toBeInTheDocument();
    await answer("the area of the rectangles");
    expect(api.answerReview).toHaveBeenCalledWith(prompt(1).itemId, "the area of the rectangles");
    expect(
      await screen.findByText("Look at what the rectangles do as they narrow."),
    ).toBeInTheDocument();
    const again = screen.getByRole("button", { name: "Answer again" });
    expect(again).toHaveFocus();
    await userEvent.click(again);
    expect(screen.getByLabelText("Your answer")).toHaveFocus();
    expect(screen.getByRole("heading", { name: "Prompt number 1?" })).toBeInTheDocument();
    expect(screen.getByText("One question first")).toBeInTheDocument();
    expect(screen.getByText("Look at what the rectangles do as they narrow.")).toBeInTheDocument();
  });

  it("offers a retry when the prompt cannot be loaded", async () => {
    api.getUpNext.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(recall(prompt(1)));
    render(<ReviewPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Prompt number 1?" })).toBeInTheDocument();
  });
});

describe("ReviewPage replies", () => {
  beforeEach(resetApi);

  it("offers the way back to the conversation when the reply moves on", async () => {
    api.getUpNext.mockResolvedValue(recall(prompt(1)));
    api.answerReview.mockResolvedValue(reply("move_on", LATER));
    render(<ReviewPage />);
    await answer("my words");
    expect(await screen.findByText(/Nothing more to add here for now/)).toBeInTheDocument();
    const focus = screen.getByRole("region", { name: "Prompt number 1?" });
    expect(within(focus).getByRole("link", { name: "Back to the conversation" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("button", { name: "Next prompt" })).toHaveFocus();
  });

  it("moves on to the next prompt after a follow-up", async () => {
    api.getUpNext.mockResolvedValueOnce(recall(prompt(1))).mockResolvedValueOnce(recall(prompt(2)));
    api.answerReview.mockResolvedValue(reply("follow_up", LATER));
    render(<ReviewPage />);
    await answer("my words");
    expect(await screen.findByText(/This prompt comes back on/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Next prompt" }));
    const next = await screen.findByRole("heading", { name: "Prompt number 2?" });
    await waitFor(() => {
      expect(next).toHaveFocus();
    });
  });

  it("keeps the typed answer and explains a failed send", async () => {
    api.getUpNext.mockResolvedValue(recall(prompt(1)));
    api.answerReview.mockRejectedValue(
      new ApiError(409, "/review/x/answer", { code: "not-prepared", retryAfterSeconds: null }),
    );
    render(<ReviewPage />);
    await answer("my words");
    expect(await screen.findByRole("alert")).toHaveTextContent("This prompt is not ready yet.");
    expect(screen.getByLabelText("Your answer")).toHaveValue("my words");
  });
});

describe("ReviewPage list and wording", () => {
  beforeEach(resetApi);

  it("lists due prompts across threads, linking to each thread's notebook", async () => {
    api.getUpNext.mockResolvedValue(null);
    api.getReviewPage.mockResolvedValue({
      items: [{ ...prompt(3), threadId: THREAD_ID }],
      nextCursor: null,
    });
    render(<ReviewPage />);
    expect(await screen.findByText("Prompt number 3?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open in notebook" })).toHaveAttribute(
      "href",
      `/notebook?thread=${THREAD_ID}`,
    );
  });

  it("never shows a verdict or a score", async () => {
    api.getUpNext.mockResolvedValue(recall(prompt(1)));
    api.answerReview.mockResolvedValue(reply("follow_up", LATER));
    render(<ReviewPage />);
    await answer("my words");
    await screen.findByText(/This prompt comes back on/);
    expect(document.body.textContent).not.toMatch(/correct|incorrect|score|streak|%/i);
  });
});
