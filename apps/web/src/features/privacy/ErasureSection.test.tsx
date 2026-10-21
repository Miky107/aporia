import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NOW } from "../../test/fixtures";
import type * as PrivacyApi from "./api";
import type { Erasure } from "./api";
import { ErasureSection } from "./ErasureSection";
import { readErasure, writeErasure } from "./privacyStorage";
import { useMemoryStorage } from "./testStorage";

const api = vi.hoisted(() => ({
  requestErasure: vi.fn(),
  getErasure: vi.fn(),
  cancelErasure: vi.fn(),
  listErasures: vi.fn(),
}));

vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof PrivacyApi>()),
  ...api,
}));

const { PrivacyApiError } = await import("./api");

const ID = "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2d";
const GRACE = "2026-11-19T10:00:00Z";

function erasure(status: Erasure["status"]): Erasure {
  return { id: ID, scope: "account", status, graceUntil: GRACE, requestedAt: NOW };
}

function problem(status: number) {
  return new PrivacyApiError(status, "/me/erase", {
    code: "x",
    retryAfterSeconds: null,
    title: null,
    detail: null,
  });
}

function resetApi(): void {
  vi.clearAllMocks();
  api.listErasures.mockResolvedValue({ items: [], nextCursor: null });
  useMemoryStorage();
}

describe("ErasureSection", () => {
  beforeEach(resetApi);

  it("needs the typed phrase, then shows the pending date and how to keep the account", async () => {
    api.requestErasure.mockResolvedValue(erasure("pending"));
    render(<ErasureSection />);
    await userEvent.click(screen.getByRole("button", { name: "Delete my account…" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    const go = screen.getByRole("button", { name: "Delete account" });
    expect(go).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Type "delete" to confirm'), "delete");
    await userEvent.click(go);
    expect(api.requestErasure).toHaveBeenCalledWith({ scope: "account" });
    expect(
      await screen.findByText(/Your account is scheduled for deletion on/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login?next=%2Fsettings",
    );
    expect(readErasure()).toEqual({ id: ID, graceUntil: GRACE });
  });

  it("returns focus to the start button when the confirmation is dismissed", async () => {
    render(<ErasureSection />);
    await userEvent.click(screen.getByRole("button", { name: "Delete my account…" }));
    expect(screen.getByRole("button", { name: "Keep my account" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete my account…" })).toHaveFocus();
  });
});

describe("ErasureSection stored erasure", () => {
  beforeEach(resetApi);

  it("resumes a stored pending erasure and cancels it", async () => {
    writeErasure({ id: ID, graceUntil: GRACE });
    api.getErasure.mockResolvedValue(erasure("pending"));
    api.cancelErasure.mockResolvedValue(erasure("cancelled"));
    render(<ErasureSection />);
    await userEvent.click(await screen.findByRole("button", { name: "Cancel the deletion" }));
    expect(api.cancelErasure).toHaveBeenCalledWith(ID);
    expect(await screen.findByText(/The deletion was cancelled/)).toBeInTheDocument();
    expect(readErasure()).toBeNull();
  });

  it("says plainly when the grace period has passed", async () => {
    writeErasure({ id: ID, graceUntil: GRACE });
    api.getErasure.mockResolvedValue(erasure("pending"));
    api.cancelErasure.mockRejectedValue(problem(409));
    render(<ErasureSection />);
    await userEvent.click(await screen.findByRole("button", { name: "Cancel the deletion" }));
    expect(await screen.findByText(/can no longer be cancelled/)).toBeInTheDocument();
  });

  it("keeps showing the stored record when signed out, with a way to sign in", async () => {
    writeErasure({ id: ID, graceUntil: GRACE });
    api.getErasure.mockRejectedValue(problem(401));
    render(<ErasureSection />);
    expect(
      await screen.findByText("Sign in again to cancel the deletion.", { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByText(/scheduled for deletion/)).toBeInTheDocument();
  });

  it("shows a completed erasure and forgets it", async () => {
    writeErasure({ id: ID, graceUntil: GRACE });
    api.getErasure.mockResolvedValue(erasure("completed"));
    render(<ErasureSection />);
    expect(await screen.findByText("Your account has been deleted.")).toBeInTheDocument();
    expect(readErasure()).toBeNull();
  });
});

describe("ErasureSection earlier requests", () => {
  beforeEach(resetApi);

  it("lists earlier deletion requests with what each one covered", async () => {
    const thread = {
      ...erasure("cancelled"),
      scope: "thread" as const,
      threadId: "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
    };
    api.listErasures.mockResolvedValue({ items: [thread], nextCursor: null });
    render(<ErasureSection />);
    const list = await screen.findByRole("list", { name: "Earlier deletion requests" });
    expect(list).toHaveTextContent(/One thread · requested .+ · Cancelled/);
    expect(api.listErasures).toHaveBeenCalledWith({ limit: 5 });
  });

  it("says so when the earlier requests cannot be read", async () => {
    api.listErasures.mockRejectedValue(new Error("down"));
    render(<ErasureSection />);
    expect(await screen.findByText("Earlier requests could not be loaded.")).toBeInTheDocument();
  });
});
