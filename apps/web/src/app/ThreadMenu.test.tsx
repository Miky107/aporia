import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NOW, THREAD_ID } from "../test/fixtures";
import type { Thread } from "../features/session/contracts";
import type { ThreadList } from "../features/thread/useThreadList";
import { ThreadMenu } from "./ThreadMenu";

const OTHER_ID = "7d9a2f5e-1c3b-4e8a-9f0d-2b6c4a8e1f37";
const THREADS: readonly Thread[] = [
  {
    id: THREAD_ID,
    title: "integrales",
    mode: "learn",
    state: "active",
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: OTHER_ID,
    title: "derivadas",
    mode: "learn",
    state: "active",
    createdAt: NOW,
    updatedAt: NOW,
  },
];

const list = vi.hoisted(() => ({
  select: vi.fn(),
  archive: vi.fn(),
  startNew: vi.fn(),
}));

vi.mock("../features/thread/useThreadList", () => ({
  useThreadList: (): ThreadList => ({
    threads: THREADS,
    currentId: THREAD_ID,
    failed: false,
    ...list,
  }),
}));

function toggle(): HTMLElement {
  return screen.getByRole("button", { name: "integrales, switch thread" });
}

describe("ThreadMenu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("opens the thread list from the title and closes it with Escape, back on the title", () => {
    render(<ThreadMenu title="integrales" />);
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("navigation", { name: "Threads" })).not.toBeInTheDocument();

    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("navigation", { name: "Threads" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("navigation", { name: "Threads" })).not.toBeInTheDocument();
    expect(toggle()).toHaveFocus();
  });

  it("switches to another thread and closes", () => {
    render(<ThreadMenu title="integrales" />);
    fireEvent.click(toggle());
    fireEvent.click(screen.getByRole("button", { name: /^derivadas ·/ }));

    expect(list.select).toHaveBeenCalledWith(THREADS[1]);
    expect(screen.queryByRole("navigation", { name: "Threads" })).not.toBeInTheDocument();
  });

  it("does not reload the thread already open", () => {
    render(<ThreadMenu title="integrales" />);
    fireEvent.click(toggle());
    fireEvent.click(screen.getByRole("button", { name: /^integrales ·/ }));

    expect(list.select).not.toHaveBeenCalled();
  });

  it("starts a new thread and closes", () => {
    render(<ThreadMenu title="integrales" />);
    fireEvent.click(toggle());
    fireEvent.click(screen.getByRole("button", { name: "New thread" }));

    expect(list.startNew).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("navigation", { name: "Threads" })).not.toBeInTheDocument();
  });

  it("closes on a click outside without moving focus", () => {
    render(
      <>
        <ThreadMenu title="integrales" />
        <p>outside</p>
      </>,
    );
    fireEvent.click(toggle());
    fireEvent.pointerDown(screen.getByText("outside"));

    expect(screen.queryByRole("navigation", { name: "Threads" })).not.toBeInTheDocument();
  });
});
