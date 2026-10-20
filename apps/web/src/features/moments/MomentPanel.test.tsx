import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { makeMoment } from "../../test/fixtures";
import { MomentPanel } from "./MomentPanel";
import { momentStore } from "./momentStore";

const FIRST_ID = "9f1f6a4e-2c3d-4e5f-8a9b-0c1d2e3f4a5b";
const SECOND_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

beforeEach(() => {
  momentStore.setState({ moments: [], focusedId: null });
});

describe("MomentPanel", () => {
  it("shows the empty message before any figure exists", () => {
    render(<MomentPanel />);
    expect(screen.getByRole("complementary", { name: "Moments panel" })).toBeInTheDocument();
    expect(screen.getByText("The figure will appear when the tutor opens it.")).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("captions the displayed figure", () => {
    momentStore.getState().add(makeMoment(FIRST_ID, 1, "Words as numbers"));
    render(<MomentPanel />);

    const caption = screen.getByText("Fig. 1 · Words as numbers", { selector: "figcaption" });
    expect(caption).toBeInTheDocument();
  });

  it("announces a new figure through a polite live region", () => {
    momentStore.getState().add(makeMoment(FIRST_ID, 1, "Words as numbers"));
    render(<MomentPanel />);

    const announcement = screen.getByText("New figure: Fig. 1, Words as numbers");
    expect(announcement).toHaveAttribute("aria-live", "polite");
  });

  it("marks the displayed figure in the strip and focuses another one on click", async () => {
    const user = userEvent.setup();
    momentStore.getState().add(makeMoment(FIRST_ID, 1, "Words as numbers"));
    momentStore.getState().add(makeMoment(SECOND_ID, 2, "Attention"));
    render(<MomentPanel />);

    const strip = screen.getByRole("navigation", { name: "Moments in this conversation" });
    const latestItem = within(strip).getByRole("button", { name: "Fig. 2 · Attention" });
    expect(latestItem).toHaveAttribute("aria-current", "true");

    await user.click(within(strip).getByRole("button", { name: "Fig. 1 · Words as numbers" }));

    expect(momentStore.getState().focusedId).toBe(FIRST_ID);
    expect(latestItem).not.toHaveAttribute("aria-current");
  });
});
