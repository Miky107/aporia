import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionStatus } from "../features/session/machine/sessionStreamMachine";
import { ConnectionStatus } from "./ConnectionStatus";

const stream = vi.hoisted((): { status: SessionStatus } => ({ status: "open" }));

vi.mock("../features/session/stream/SessionStreamProvider", () => ({
  useStreamStatus: () => stream.status,
}));

function show(status: SessionStatus): ReturnType<typeof render> {
  stream.status = status;
  return render(<ConnectionStatus />);
}

describe("ConnectionStatus", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("says nothing while the stream is open", () => {
    show("open");

    expect(screen.getByRole("status")).toHaveTextContent("");
    expect(screen.getByRole("status")).not.toHaveAttribute("data-status");
  });

  it("stays quiet through a brief reconnect", () => {
    const view = show("open");
    stream.status = "reconnecting";
    view.rerender(<ConnectionStatus />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    stream.status = "open";
    view.rerender(<ConnectionStatus />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("shows a reconnect that lasts", () => {
    const view = show("open");
    stream.status = "reconnecting";
    view.rerender(<ConnectionStatus />);
    act(() => {
      vi.advanceTimersByTime(1600);
    });

    expect(screen.getByRole("status")).toHaveTextContent("Reconnecting…");
    expect(screen.getByRole("status")).toHaveAttribute("data-status", "reconnecting");
  });

  it("reports a failure at once", () => {
    const view = show("open");
    stream.status = "failed";
    view.rerender(<ConnectionStatus />);
    act(() => {
      vi.advanceTimersByTime(0);
    });

    expect(screen.getByRole("status")).toHaveTextContent("Lost the connection to the tutor.");
  });
});
