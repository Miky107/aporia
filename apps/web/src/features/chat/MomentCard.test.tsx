import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { MomentCard } from "./MomentCard";

function renderCard(onOpen = vi.fn<() => void>()): { readonly onOpen: ReturnType<typeof vi.fn<() => void>> } {
  render(
    <ul>
      <MomentCard figNumber={1} title="Words as numbers" onOpen={onOpen} />
    </ul>,
  );
  return { onOpen };
}

describe("MomentCard", () => {
  it("shows the figure reference and names the button after the figure", () => {
    renderCard();
    expect(screen.getByText("Fig. 1 · Words as numbers")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "View Fig. 1: Words as numbers" }),
    ).toBeInTheDocument();
  });

  it("calls onOpen when the card is activated", async () => {
    const user = userEvent.setup();
    const { onOpen } = renderCard();

    await user.click(screen.getByRole("button", { name: "View Fig. 1: Words as numbers" }));

    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
