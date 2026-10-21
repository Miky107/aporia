import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { MomentList, Notebook, Thread } from "@aporia/core/generated";
import { describe, expect, it, vi } from "vitest";

import { MOMENT_ID, NOW, THREAD_ID } from "../../test/fixtures";
import { ApiError } from "../session/api/http";
import type { NotebookApi } from "./notebookApi";
import { NotebookPage } from "./NotebookPage";

const OTHER_ID = "7d9a2f5e-1c3b-4e8a-9f0d-2b6c4a8e1f37";
const SESSION = "f47ac10b-58cc-4372-a567-0e02b2c3d479";

const THREAD: Thread = {
  id: THREAD_ID,
  title: "Integrales",
  mode: "learn",
  state: "active",
  lang: "es",
  createdAt: NOW,
  updatedAt: NOW,
};

const EMPTY_NOTEBOOK: Notebook = {
  threadId: THREAD_ID,
  discovered: [],
  explanations: [],
  nextCursor: null,
  pending: [],
  summary: null,
  toReview: [],
};

const FULL_NOTEBOOK: Notebook = {
  ...EMPTY_NOTEBOOK,
  discovered: [
    { figNumber: 2, momentId: MOMENT_ID, text: "Area under a curve as a limit of sums" },
  ],
  explanations: [
    {
      id: "e1",
      eventId: "ev1",
      createdAt: NOW,
      text: "The rectangles get thinner, so the gaps vanish.",
    },
  ],
  nextCursor: "c1",
  pending: [
    { text: "Why does the limit exist at all?", closed: false },
    { text: "What is a partition?", closed: true },
  ],
  toReview: [
    {
      itemId: "5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d",
      dueAt: NOW,
      text: "Riemann sum",
      conceptLabel: "Riemann sums",
    },
  ],
  summary: { lang: "en", text: "We built the integral from sums.", updatedAt: NOW },
};

const MOMENTS: MomentList = {
  items: [
    {
      id: MOMENT_ID,
      figNumber: 2,
      title: "Rectangles under a parabola",
      pinnedName: "my sums",
      sessionId: SESSION,
      threadId: THREAD_ID,
      turnId: "t1",
      createdAt: NOW,
    },
  ],
  latest: null,
  nextCursor: null,
};

function fakeApi(overrides: Partial<NotebookApi> = {}): NotebookApi {
  return {
    getThread: vi.fn(() => Promise.resolve(THREAD)),
    getNotebook: vi.fn(() => Promise.resolve(EMPTY_NOTEBOOK)),
    listMoments: vi.fn(() => Promise.resolve({ items: [], latest: null, nextCursor: null })),
    setLang: vi.fn((_id: string, lang: string) => Promise.resolve({ ...THREAD, lang })),
    searchThreads: vi.fn(() => Promise.resolve([])),
    unarchive: vi.fn(() => Promise.resolve(THREAD)),
    ...overrides,
  };
}

describe("NotebookPage reading", () => {
  it("asks for a thread when none is known", () => {
    render(<NotebookPage api={fakeApi()} threadId={null} />);
    expect(screen.getByText(/There is no open thread yet/)).toBeInTheDocument();
  });

  it("moves from loading to the thread with inviting empty states", async () => {
    render(<NotebookPage api={fakeApi()} threadId={THREAD_ID} />);
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(await screen.findByText("Thread: Integrales")).toBeInTheDocument();
    expect(screen.getByText(/A summary appears here/)).toBeInTheDocument();
    expect(screen.getByText(/Pin a figure in the conversation/)).toBeInTheDocument();
    expect(screen.getByText(/kept here exactly as you said it/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
  });

  it("shows an error with a retry that loads again", async () => {
    const getThread = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue(THREAD);
    render(<NotebookPage api={fakeApi({ getThread })} threadId={THREAD_ID} />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Thread: Integrales")).toBeInTheDocument();
    expect(getThread).toHaveBeenCalledTimes(2);
  });

  it("renders every section, quotes explanations literally and pages them", async () => {
    const getNotebook = vi.fn((_id: string, cursor?: string) =>
      Promise.resolve(
        cursor === undefined
          ? FULL_NOTEBOOK
          : {
              ...FULL_NOTEBOOK,
              nextCursor: null,
              explanations: [{ id: "e2", eventId: "ev2", createdAt: NOW, text: "Older words." }],
            },
      ),
    );
    render(
      <NotebookPage
        api={fakeApi({ getNotebook, listMoments: () => Promise.resolve(MOMENTS) })}
        threadId={THREAD_ID}
      />,
    );
    expect(await screen.findByText("We built the integral from sums.")).toBeInTheDocument();
    expect(screen.getByText("The rectangles get thinner, so the gaps vanish.").tagName).toBe(
      "BLOCKQUOTE",
    );
    expect(screen.getByText("Why does the limit exist at all?").closest("li")).not.toHaveClass(
      "notebook__item--closed",
    );
    expect(screen.getByText("What is a partition?").closest("li")).toHaveClass(
      "notebook__item--closed",
    );
    expect(screen.getByText("worked through")).toBeInTheDocument();
    expect(screen.getByText("Riemann sums")).toBeInTheDocument();
    expect(screen.getByText("Rectangles under a parabola")).toBeInTheDocument();
    expect(screen.getByText("pinned as «my sums»")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(await screen.findByText("Older words.")).toBeInTheDocument();
    expect(getNotebook).toHaveBeenLastCalledWith(THREAD_ID, "c1");
    expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
  });
});

describe("NotebookPage language", () => {
  it("saves the thread language and says so", async () => {
    const api = fakeApi();
    render(<NotebookPage api={api} threadId={THREAD_ID} />);
    fireEvent.change(await screen.findByLabelText("Tutor language"), { target: { value: "en" } });
    expect(await screen.findByText(/answer in English from the next turn/)).toBeInTheDocument();
    expect(api.setLang).toHaveBeenCalledWith(THREAD_ID, "en");
    expect(screen.getByLabelText("Tutor language")).toHaveValue("en");
  });

  it("turns read-only when the language change meets an archived thread", async () => {
    const setLang = vi.fn(() => Promise.reject(new ApiError(409, "/threads/x")));
    render(<NotebookPage api={fakeApi({ setLang })} threadId={THREAD_ID} />);
    fireEvent.change(await screen.findByLabelText("Tutor language"), { target: { value: "en" } });
    expect(await screen.findByText("This thread is archived")).toBeInTheDocument();
    expect(screen.getByLabelText("Tutor language")).toBeDisabled();
    expect(screen.queryByText(/could not be changed/)).not.toBeInTheDocument();
  });

  it("shows an archived thread read-only from the start", async () => {
    const getThread = (): Promise<Thread> => Promise.resolve({ ...THREAD, state: "archived" });
    render(<NotebookPage api={fakeApi({ getThread })} threadId={THREAD_ID} />);
    expect(await screen.findByText("This thread is archived")).toBeInTheDocument();
    expect(screen.getByLabelText("Tutor language")).toBeDisabled();
  });
});

describe("NotebookPage archive", () => {
  it("restores an archived thread and leaves read-only mode", async () => {
    const getThread = (): Promise<Thread> => Promise.resolve({ ...THREAD, state: "archived" });
    const api = fakeApi({ getThread });
    render(<NotebookPage api={api} threadId={THREAD_ID} />);
    fireEvent.click(await screen.findByRole("button", { name: "Restore thread" }));
    await waitFor(() => {
      expect(screen.queryByText("This thread is archived")).not.toBeInTheDocument();
    });
    expect(api.unarchive).toHaveBeenCalledWith(THREAD_ID);
    expect(screen.getByLabelText("Tutor language")).toBeEnabled();
  });

  it("keeps the thread archived and says so when restoring fails", async () => {
    const getThread = (): Promise<Thread> => Promise.resolve({ ...THREAD, state: "archived" });
    const unarchive = vi.fn(() => Promise.reject(new Error("down")));
    render(<NotebookPage api={fakeApi({ getThread, unarchive })} threadId={THREAD_ID} />);
    fireEvent.click(await screen.findByRole("button", { name: "Restore thread" }));
    expect(await screen.findByText(/could not be restored/)).toBeInTheDocument();
    expect(screen.getByText("This thread is archived")).toBeInTheDocument();
  });
});

describe("NotebookPage search", () => {
  it("finds other threads and links to their notebooks", async () => {
    const other: Thread = { ...THREAD, id: OTHER_ID, title: "Derivadas", state: "archived" };
    const searchThreads = vi.fn(() => Promise.resolve([other]));
    render(<NotebookPage api={fakeApi({ searchThreads })} threadId={null} />);
    fireEvent.change(screen.getByLabelText("Find a thread"), { target: { value: "  deriv " } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    const link = await screen.findByRole("link", { name: "Derivadas" });
    expect(link).toHaveAttribute("href", `/notebook?thread=${OTHER_ID}`);
    expect(searchThreads).toHaveBeenCalledWith("deriv");
    expect(screen.getByText("One thread found.")).toBeInTheDocument();
  });

  it("says when nothing matches", async () => {
    render(<NotebookPage api={fakeApi()} threadId={null} />);
    fireEvent.change(screen.getByLabelText("Find a thread"), { target: { value: "zeta" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => {
      expect(screen.getByText("No thread matches «zeta».")).toBeInTheDocument();
    });
  });
});
