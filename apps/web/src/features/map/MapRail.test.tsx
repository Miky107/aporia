import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { MapNode } from "../thread/threadMap";
import { MapRail } from "./MapRail";

const NODES: readonly MapNode[] = [
  {
    momentId: "m-1",
    figNumber: 1,
    title: "Words as numbers",
    state: "explained",
    quote: "a letter is a code",
    pinned: false,
    current: false,
  },
  {
    momentId: "m-2",
    figNumber: 2,
    title: "A script",
    state: "seen",
    quote: null,
    pinned: false,
    current: true,
  },
];

function renderRail(
  nodes: readonly MapNode[] = NODES,
  onHide = vi.fn(),
): ReturnType<typeof render> {
  return render(<MapRail nodes={nodes} open onHide={onHide} />);
}

describe("MapRail", () => {
  it("is named as the comprehension map and lists each figure with its state", () => {
    renderRail();

    const rail = screen.getByRole("complementary", { name: "Comprehension map" });
    expect(within(rail).getByText("Words as numbers")).toBeInTheDocument();
    const list = within(rail).getByRole("list", { name: "Figures by idea" });
    expect(within(list).getByText("you can explain it")).toBeInTheDocument();
    expect(within(list).getByText("Fig. 1")).toBeInTheDocument();
  });

  it("marks the newest idea as the current step", () => {
    renderRail();

    expect(screen.getByRole("button", { name: /^A script/ })).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(screen.getByRole("button", { name: /^Words as numbers/ })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("keeps the legend folded behind a toggle", () => {
    renderRail();

    const legend = screen.getByRole("list", { name: "States" });
    expect(legend).not.toBeVisible();
    fireEvent.click(screen.getByText("?"));
    expect(legend.closest("details")).toHaveAttribute("open");
  });

  it("shows the empty copy instead of a list when there are no figures", () => {
    renderRail([]);

    expect(screen.getByText("Figures will appear here as you go.")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Figures by idea" })).toBeNull();
  });
});

describe("MapRail interaction", () => {
  it("moves focus through the list with the arrow, Home and End keys", () => {
    renderRail();
    const list = screen.getByRole("list", { name: "Figures by idea" });
    const first = within(list).getAllByRole("button")[0];
    first?.focus();

    fireEvent.keyDown(first as HTMLElement, { key: "ArrowDown" });
    expect(document.activeElement).toBe(within(list).getAllByRole("button")[1]);

    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "End" });
    expect(document.activeElement).toBe(within(list).getAllByRole("button").at(-1));

    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowDown" });
    expect(document.activeElement).toBe(within(list).getAllByRole("button")[0]);
  });

  it("expands a figure to show the learner's own words, and hides them again", () => {
    renderRail();
    const expander = screen.getByRole("button", { name: "Show details for Words as numbers" });

    expect(expander).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(expander);

    expect(expander).toHaveAttribute("aria-expanded", "true");
    const panel = document.getElementById(expander.getAttribute("aria-controls") ?? "");
    expect(panel).toHaveTextContent("You explained it as: «a letter is a code»");

    fireEvent.click(expander);
    expect(panel).not.toBeVisible();
  });

  it("says the learner has not explained a figure yet when there is no answer", () => {
    renderRail();

    fireEvent.click(screen.getByRole("button", { name: "Show details for A script" }));

    expect(screen.getByText("You have not explained it in your own words yet.")).toBeVisible();
  });

  it("calls onHide from the close button", () => {
    const onHide = vi.fn();
    renderRail(NODES, onHide);

    fireEvent.click(screen.getByRole("button", { name: "Hide map" }));

    expect(onHide).toHaveBeenCalledOnce();
  });
});
