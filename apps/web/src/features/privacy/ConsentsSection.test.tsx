import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NOW } from "../../test/fixtures";
import type * as PrivacyApi from "./api";
import { ConsentsSection } from "./ConsentsSection";

const api = vi.hoisted(() => ({ listConsents: vi.fn(), updateConsent: vi.fn() }));

vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof PrivacyApi>()),
  ...api,
}));

const TRACE = { purpose: "trace_content", granted: false, policyVersion: 2, recordedAt: NOW };
const CURRENT_POLICY = 3;

describe("ConsentsSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.listConsents.mockResolvedValue({ items: [TRACE], policyVersion: CURRENT_POLICY });
  });

  it("shows one switch per purpose with the policy version of each recorded choice", async () => {
    render(<ConsentsSection />);
    expect(await screen.findAllByRole("switch")).toHaveLength(4);
    expect(screen.getByText(/Policy version 2/)).toBeInTheDocument();
    expect(screen.getAllByText("Not chosen yet")).toHaveLength(3);
  });

  it("grants a purpose under the server's current policy version and reflects the saved state", async () => {
    api.updateConsent.mockResolvedValue({ ...TRACE, granted: true, policyVersion: CURRENT_POLICY });
    render(<ConsentsSection />);
    const toggle = await screen.findByRole("switch", {
      name: "Keep conversation content in diagnostics",
    });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    await userEvent.click(toggle);
    expect(api.updateConsent).toHaveBeenCalledWith({
      purpose: "trace_content",
      granted: true,
      policyVersion: CURRENT_POLICY,
    });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText(/Policy version 3/)).toBeInTheDocument();
  });

  it("sends the current policy version for a purpose never chosen", async () => {
    api.updateConsent.mockResolvedValue({
      purpose: "product_email",
      granted: true,
      policyVersion: CURRENT_POLICY,
      recordedAt: NOW,
    });
    render(<ConsentsSection />);
    await userEvent.click(await screen.findByRole("switch", { name: "Product emails" }));
    expect(api.updateConsent).toHaveBeenCalledWith({
      purpose: "product_email",
      granted: true,
      policyVersion: CURRENT_POLICY,
    });
  });

  it("keeps the previous state and says so when a change fails", async () => {
    api.updateConsent.mockRejectedValue(new Error("down"));
    render(<ConsentsSection />);
    const toggle = await screen.findByRole("switch", { name: "Product emails" });
    await userEvent.click(toggle);
    expect(await screen.findByRole("alert")).toHaveTextContent("This change was not saved.");
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });

  it("offers a retry when the choices cannot be loaded", async () => {
    api.listConsents.mockRejectedValueOnce(new Error("down"));
    render(<ConsentsSection />);
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findAllByRole("switch")).toHaveLength(4);
  });
});
