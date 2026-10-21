import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NOW, THREAD_ID } from "../../test/fixtures";
import type { Thread } from "../session/contracts";
import { ThreadSwitcher } from "./ThreadSwitcher";
import type { ThreadSwitcherProps } from "./ThreadSwitcher";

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
    title: "",
    mode: "debug",
    state: "active",
    createdAt: NOW,
    updatedAt: "2026-10-18T09:00:00Z",
  },
];

/** The select button of a row: its name starts with the title, so the archive button ("Archive …") never matches. */
function selectButton(title: string): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(`^${title} ·`) });
}

function renderSwitcher(overrides: Partial<ThreadSwitcherProps> = {}): {
  readonly onSelect: ReturnType<typeof vi.fn<(thread: Thread) => void>>;
  readonly onArchive: ReturnType<typeof vi.fn<(thread: Thread) => void>>;
  readonly onNew: ReturnType<typeof vi.fn<() => void>>;
} {
  const onSelect = vi.fn<(thread: Thread) => void>();
  const onArchive = vi.fn<(thread: Thread) => void>();
  const onNew = vi.fn<() => void>();
  render(
    <ThreadSwitcher
      threads={THREADS}
      currentId={THREAD_ID}
      failed={false}
      onSelect={onSelect}
      onArchive={onArchive}
      onNew={onNew}
      {...overrides}
    />,
  );
  return { onSelect, onArchive, onNew };
}

describe("ThreadSwitcher", () => {
  it("lists each thread with its title, mode and updated date", () => {
    renderSwitcher();

    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(selectButton("integrales")).toHaveTextContent("Learn");
    expect(selectButton("integrales")).toHaveTextContent(/Updated .*2026/);
    expect(selectButton("Untitled thread")).toHaveTextContent("Debug");
  });

  it("marks the current thread and selects another one", () => {
    const { onSelect } = renderSwitcher();

    expect(selectButton("integrales")).toHaveAttribute("aria-current", "true");
    expect(selectButton("Untitled thread")).toHaveAttribute("aria-current", "false");
    fireEvent.click(selectButton("Untitled thread"));

    expect(onSelect).toHaveBeenCalledWith(THREADS[1]);
  });

  it("archives a thread through the button named after it", () => {
    const { onArchive } = renderSwitcher();

    fireEvent.click(screen.getByRole("button", { name: "Archive integrales" }));

    expect(onArchive).toHaveBeenCalledWith(THREADS[0]);
  });

  it("starts a blank thread from the new button", () => {
    const { onNew } = renderSwitcher();

    fireEvent.click(screen.getByRole("button", { name: "New thread" }));

    expect(onNew).toHaveBeenCalledTimes(1);
  });

  it("shows an alert instead of an empty message when loading failed", () => {
    renderSwitcher({ threads: [], failed: true });

    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong with your threads.");
    expect(screen.queryByText("No threads yet.")).not.toBeInTheDocument();
  });

  it("explains an empty list", () => {
    renderSwitcher({ threads: [], currentId: null });

    expect(screen.getByText("No threads yet.")).toBeInTheDocument();
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });
});
