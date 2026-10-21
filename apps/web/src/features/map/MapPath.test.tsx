import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MapRail } from "./MapRail";

const HREF = "/path?thread=t-1";

describe("MapRail learning path", () => {
  it("lists the path's ideas with their states and links to the page", () => {
    render(
      <MapRail
        nodes={[]}
        open
        onHide={vi.fn()}
        path={{
          items: [
            { key: "a", title: "Alpha idea", state: "explained" },
            { key: "b", title: "Beta idea", state: null },
          ],
          href: HREF,
        }}
      />,
    );

    const list = screen.getByRole("list", { name: "Ideas in the study plan" });
    const [first, second] = within(list).getAllByRole("listitem");
    expect(first).toHaveTextContent("Alpha idea");
    expect(first).toHaveTextContent("you can explain it");
    expect(second).toHaveTextContent("not started");
    expect(screen.getByRole("link", { name: "Open the study plan" })).toHaveAttribute("href", HREF);
  });

  it("tells understood with help apart from solved on your own, in words", () => {
    render(
      <MapRail
        nodes={[]}
        open
        onHide={vi.fn()}
        path={{
          items: [
            { key: "a", title: "Alpha idea", state: "practiced", support: "help" },
            { key: "b", title: "Beta idea", state: "explained", support: "own" },
            { key: "c", title: "Gamma idea", state: "seen", support: null },
          ],
          href: HREF,
        }}
      />,
    );

    const list = screen.getByRole("list", { name: "Ideas in the study plan" });
    const [first, second, third] = within(list).getAllByRole("listitem");
    expect(first).toHaveTextContent("understood with help");
    expect(second).toHaveTextContent("solved on your own");
    expect(third).not.toHaveTextContent(/with help|on your own/);
  });

  it("keeps only the link when the thread has no path yet", () => {
    render(<MapRail nodes={[]} open onHide={vi.fn()} path={{ items: null, href: HREF }} />);

    expect(screen.queryByRole("list", { name: "Ideas in the study plan" })).toBeNull();
    expect(
      screen.getByText(
        "An ordered list of the ideas in this conversation, to study one after another.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Build a study plan" })).toBeInTheDocument();
  });

  it("shows no path group without a thread", () => {
    render(<MapRail nodes={[]} open onHide={vi.fn()} />);

    expect(screen.queryByRole("link", { name: "Open the study plan" })).toBeNull();
  });
});
