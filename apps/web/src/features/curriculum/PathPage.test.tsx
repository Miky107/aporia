import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  cancelJob,
  CurriculumApiError,
  decideLink,
  getCoverage,
  getCurriculum,
  getJob,
  listLinks,
  requestCompile,
} from "./api";
import type * as ApiModule from "./api";
import type * as PollingModule from "../../lib/usePolling";
import { PathPage } from "./PathPage";
import { coverage, job, link, VERSION } from "./testData";

vi.mock("./api", async (importOriginal) => {
  const actual = await importOriginal<typeof ApiModule>();
  return {
    CurriculumApiError: actual.CurriculumApiError,
    getCurriculum: vi.fn(),
    getCoverage: vi.fn(),
    requestCompile: vi.fn(),
    getJob: vi.fn(),
    cancelJob: vi.fn(),
    listLinks: vi.fn(),
    decideLink: vi.fn(),
  };
});

vi.mock("../../lib/usePolling", async (importOriginal) => {
  const actual = await importOriginal<typeof PollingModule>();
  return {
    ...actual,
    usePolling: (tick: () => Promise<void>, active: boolean) => {
      actual.usePolling(tick, active, 5);
    },
  };
});

const notFound = (): CurriculumApiError =>
  new CurriculumApiError(404, "/threads/t/curriculum", {
    code: "not-found",
    retryAfterSeconds: null,
  });

beforeEach(() => {
  window.history.replaceState({}, "", "/path?thread=thread-1");
  vi.mocked(getCurriculum).mockReset().mockResolvedValue(VERSION);
  vi.mocked(getCoverage)
    .mockReset()
    .mockResolvedValue([coverage("a", "explained"), coverage("b", "review")]);
  vi.mocked(listLinks).mockReset().mockResolvedValue({ items: [], nextCursor: null });
  vi.mocked(requestCompile).mockReset();
  vi.mocked(getJob).mockReset();
  vi.mocked(cancelJob).mockReset();
  vi.mocked(decideLink).mockReset();
});

afterEach(() => {
  window.history.replaceState({}, "", "/");
});

describe("PathPage", () => {
  it("says whether an idea was understood with help or solved on your own", async () => {
    const at = "2026-10-19T10:00:00Z";
    vi.mocked(getCoverage).mockResolvedValue([
      coverage("a", "explained", { explained: at }),
      coverage("b", "independent", { practiced: at, independent: at }),
    ]);
    render(<PathPage />);

    const list = await screen.findByRole("list", { name: "Ideas in learning order" });
    const [alpha, beta, gamma] = within(list).getAllByRole("listitem");
    expect(within(alpha as HTMLElement).getByText("understood with help")).toBeInTheDocument();
    expect(within(beta as HTMLElement).getByText("solved on your own")).toBeInTheDocument();
    expect(gamma).not.toHaveTextContent(/with help|on your own/);
  });

  it("lists the ideas in order with their state and what they build on", async () => {
    render(<PathPage />);

    const list = await screen.findByRole("list", { name: "Ideas in learning order" });
    const steps = within(list).getAllByRole("listitem");
    expect(steps.map((step) => within(step).getByRole("heading").textContent)).toEqual([
      "Alpha idea",
      "Beta idea",
      "Gamma idea",
    ]);
    expect(within(steps[0] as HTMLElement).getByText("you can explain it")).toBeInTheDocument();
    expect(within(steps[1] as HTMLElement).getByText("review")).toBeInTheDocument();
    expect(within(steps[2] as HTMLElement).getByText("not started")).toBeInTheDocument();
    expect(
      within(steps[2] as HTMLElement).getByText("Builds on Alpha idea and Beta idea"),
    ).toBeInTheDocument();
    expect(getCurriculum).toHaveBeenCalledWith("thread-1");
  });

  it("shows a load error with a retry", async () => {
    vi.mocked(getCurriculum).mockRejectedValueOnce(new Error("down"));
    render(<PathPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The study plan could not be loaded.");
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("list", { name: "Ideas in learning order" }),
    ).toBeInTheDocument();
  });

  it("asks for a thread when there is none", () => {
    window.history.replaceState({}, "", "/path");
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() });
    render(<PathPage />);
    vi.unstubAllGlobals();

    expect(
      screen.getByText("There is no open thread yet. Start a conversation first."),
    ).toBeInTheDocument();
    expect(getCurriculum).not.toHaveBeenCalled();
  });
});

describe("PathPage compile", () => {
  it("invites a compile when there is no path, then shows progress and the new path", async () => {
    vi.mocked(getCurriculum).mockRejectedValueOnce(notFound());
    vi.mocked(requestCompile).mockResolvedValue(job("running", 0.25));
    vi.mocked(getJob).mockResolvedValue(job("succeeded"));
    render(<PathPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Build a study plan" }));
    expect(await screen.findByRole("progressbar", { name: "Study plan progress" })).toHaveAttribute(
      "aria-valuenow",
      "25",
    );
    expect(screen.getByText("Building the study plan, 25% done")).toBeInTheDocument();
    expect(
      await screen.findByRole("list", { name: "Ideas in learning order" }),
    ).toBeInTheDocument();
    expect(screen.getByText("The study plan is ready.")).toBeInTheDocument();
  });

  it("says when the compile failed and offers to try again", async () => {
    vi.mocked(getCurriculum).mockRejectedValue(notFound());
    vi.mocked(requestCompile).mockResolvedValue(job("failed"));
    render(<PathPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Build a study plan" }));
    expect(
      await screen.findByText("The study plan could not be built this time. Nothing changed."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("cancels a running compile", async () => {
    vi.mocked(getCurriculum).mockRejectedValue(notFound());
    vi.mocked(requestCompile).mockResolvedValue(job("running"));
    vi.mocked(getJob).mockResolvedValue(job("running"));
    vi.mocked(cancelJob).mockResolvedValue(job("cancelled"));
    render(<PathPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Build a study plan" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(
      await screen.findByText("Building the plan was cancelled. Nothing changed."),
    ).toBeInTheDocument();
  });
});

describe("PathPage connections", () => {
  it("asks only for the links suggested in this thread and names their ends with the titles the server gives", async () => {
    vi.mocked(listLinks).mockResolvedValue({
      items: [
        link("l-1", { nodeAId: "x", nodeBId: "y", fromTitle: "Ohm's law", toTitle: "Resistance" }),
      ],
      nextCursor: null,
    });
    render(<PathPage />);

    const list = await screen.findByRole("list", { name: "Connections to decide" });
    expect(within(list).getByText("Ohm's law and Resistance")).toBeInTheDocument();
    expect(listLinks).toHaveBeenCalledWith({ status: "suggested", threadId: "thread-1" });
  });

  it("describes each link in plain words and notes when the ideas cannot be named", async () => {
    vi.mocked(listLinks).mockResolvedValue({
      items: [
        link("l-1", { nodeAId: "a", nodeBId: "c", relation: "prerequisite" }),
        link("l-2", { mapping: "flow is like current" }),
      ],
      nextCursor: null,
    });
    render(<PathPage />);

    const list = await screen.findByRole("list", { name: "Connections to decide" });
    expect(within(list).getByText("One idea builds on the other")).toBeInTheDocument();
    expect(within(list).getByText("Alpha idea and Gamma idea")).toBeInTheDocument();
    expect(within(list).getByText("flow is like current")).toBeInTheDocument();
    expect(within(list).getAllByText("The two ideas cannot be named here yet.")).toHaveLength(1);
  });

  it("removes a confirmed link and moves focus to the next one", async () => {
    vi.mocked(listLinks).mockResolvedValue({
      items: [link("l-1"), link("l-2", { relation: "contrasts_with" })],
      nextCursor: null,
    });
    vi.mocked(decideLink).mockResolvedValue(link("l-1", { status: "confirmed" }));
    render(<PathPage />);

    const list = await screen.findByRole("list", { name: "Connections to decide" });
    fireEvent.click(within(list).getAllByRole("button", { name: "Confirm" })[0] as HTMLElement);
    await waitFor(() => {
      expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    });
    expect(screen.getByText("Kept as related.")).toBeInTheDocument();
    expect(document.activeElement).toBe(within(list).getByRole("button", { name: "Confirm" }));
  });

  it("restores a link when the choice cannot be saved", async () => {
    vi.mocked(listLinks).mockResolvedValue({ items: [link("l-1")], nextCursor: null });
    vi.mocked(decideLink).mockRejectedValue(new Error("down"));
    render(<PathPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Not related" }));
    expect(
      await screen.findByText(
        "That choice could not be saved, so the connection is back in the list.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Not related" })).toBeInTheDocument();
  });
});
