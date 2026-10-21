import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { eventFor } from "../../test/events";
import { THREAD_ID } from "../../test/fixtures";
import type { ThreadModeSource } from "../session/contracts";
import { conversationStore } from "../session/conversation/conversationStore";
import { StanceHint } from "./StanceHint";
import { EMPTY_THREAD } from "./threadData";
import { threadStore } from "./threadStore";
import type { StanceApi, StanceSource } from "./useThreadStance";

const MENU = "How Aporia accompanies this thread";

function fakeApi(
  read: StanceSource,
  chosen?: StanceSource,
): StanceApi & {
  readonly choose: ReturnType<typeof vi.fn>;
} {
  return {
    read: vi.fn(() => Promise.resolve(read)),
    choose: vi.fn(() =>
      chosen === undefined ? Promise.reject(new Error("409")) : Promise.resolve(chosen),
    ),
  };
}

function thread(mode: StanceSource["mode"], modeSource: ThreadModeSource): StanceSource {
  return { mode, modeSource };
}

function toggle(name: RegExp): HTMLElement {
  return screen.getByRole("button", { name });
}

/** An option of the open stance menu. */
function option(name: RegExp): HTMLElement {
  return within(screen.getByRole("group", { name: MENU })).getByRole("button", { name });
}

describe("StanceHint", () => {
  beforeEach(() => {
    threadStore.getState().restore(EMPTY_THREAD);
    conversationStore.getState().setThreadId(THREAD_ID);
  });

  it("shows nothing while the stance is still pending", async () => {
    const api = fakeApi(thread("learn", "pending"));
    const { container } = render(<StanceHint api={api} />);
    await waitFor(() => {
      expect(api.read).toHaveBeenCalledWith(THREAD_ID);
    });
    expect(container).toBeEmptyDOMElement();
  });

  it("reads the stance and opens the five stances, without a hand-back while inferred", async () => {
    render(<StanceHint api={fakeApi(thread("learn", "inferred"))} />);
    const button = await screen.findByRole("button", { name: /^Learning\. Change/ });
    expect(button).toHaveTextContent("Learningchange");
    fireEvent.click(button);
    const menu = screen.getByRole("group", { name: MENU });
    expect(menu.querySelectorAll("button")).toHaveLength(5);
    expect(option(/^Learn/)).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: /Let Aporia decide/ })).not.toBeInTheDocument();
  });

  it("pins the chosen stance and shows it as the person's choice after the server replies", async () => {
    const api = fakeApi(thread("learn", "inferred"), thread("debug", "person"));
    render(<StanceHint api={api} />);
    fireEvent.click(await screen.findByRole("button", { name: /^Learning\. Change/ }));
    fireEvent.click(option(/^Debug/));
    expect(api.choose).toHaveBeenCalledWith(THREAD_ID, "debug");
    const chosen = await screen.findByRole("button", { name: /^Debugging, you chose it/ });
    expect(chosen).toHaveTextContent("you chose");
    expect(screen.queryByRole("group", { name: MENU })).not.toBeInTheDocument();
  });

  it("offers to let Aporia decide when the person chose, and hands the stance back", async () => {
    const api = fakeApi(thread("studio", "person"), thread("research", "inferred"));
    render(<StanceHint api={api} />);
    fireEvent.click(await screen.findByRole("button", { name: /^Creating, you chose it/ }));
    fireEvent.click(option(/^Let Aporia decide/));
    expect(api.choose).toHaveBeenCalledWith(THREAD_ID, "auto");
    expect(await screen.findByRole("button", { name: /^Researching\. Change/ })).toBeVisible();
  });

  it("follows thread.mode_changed while the turn runs", async () => {
    const unread: StanceApi = { read: () => new Promise(() => undefined), choose: vi.fn() };
    render(<StanceHint api={unread} />);
    act(() => {
      threadStore
        .getState()
        .applyEvent(eventFor("thread.mode_changed", { mode: "practice", source: "inferred" }, 1));
    });
    expect(await screen.findByRole("button", { name: /^Practicing\. Change/ })).toBeVisible();
  });

  it("says so quietly when the change fails and keeps the server's stance", async () => {
    render(<StanceHint api={fakeApi(thread("learn", "inferred"))} />);
    fireEvent.click(await screen.findByRole("button", { name: /^Learning\. Change/ }));
    fireEvent.click(option(/^Practice/));
    expect(await screen.findByRole("status")).toHaveTextContent("It could not be changed");
    expect(toggle(/^Learning\. Change/)).toBeVisible();
  });
});
