import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NOW } from "../../test/fixtures";
import type * as PrivacyApi from "./api";
import type { ExportJob } from "./api";
import { ExportSection } from "./ExportSection";
import { readExportId, writeExportId } from "./privacyStorage";
import { useMemoryStorage } from "./testStorage";

const api = vi.hoisted(() => ({
  requestExport: vi.fn(),
  getExport: vi.fn(),
  downloadExport: vi.fn(),
  listExports: vi.fn(),
}));

vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof PrivacyApi>()),
  ...api,
}));

const { PrivacyApiError } = await import("./api");

const ID = "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2d";

function job(status: ExportJob["status"], extra: Partial<ExportJob> = {}): ExportJob {
  return { id: ID, status, requestedAt: NOW, format: "aporia-export/v1", ...extra };
}

const READY = job("ready", {
  sizeBytes: 2048,
  download: { token: "tok", expiresAt: "2026-10-27T10:00:00Z" },
});

async function flush(ms = 0): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function setUp(): void {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    api.listExports.mockResolvedValue({ items: [], nextCursor: null });
    useMemoryStorage();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}

describe("ExportSection progress and download", () => {
  setUp();

  it("requests a copy, follows its progress by polling and remembers it for a reload", async () => {
    api.requestExport.mockResolvedValue(job("queued"));
    api.getExport
      .mockResolvedValueOnce(job("running", { progress: 0.4 }))
      .mockResolvedValueOnce(READY);
    render(<ExportSection />);
    fireEvent.click(screen.getByRole("button", { name: "Prepare my copy" }));
    await flush();
    expect(screen.getByText(/Your copy is waiting/)).toBeInTheDocument();
    expect(readExportId()).toBe(ID);
    await flush(2000);
    expect(screen.getByText("Preparing your copy… 40%")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    await flush(2000);
    expect(screen.getByText("Your copy is ready.")).toBeInTheDocument();
    expect(screen.getByText(/2 KB · available until/)).toBeInTheDocument();
  });

  it("downloads the ready copy once through an object URL and forgets it", async () => {
    writeExportId(ID);
    api.getExport.mockResolvedValue(READY);
    api.downloadExport.mockResolvedValue(new Blob(["zip"]));
    const create = vi.fn(() => "blob:x");
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    render(<ExportSection />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    await flush();
    expect(api.downloadExport).toHaveBeenCalledWith(ID, "tok");
    expect(click).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith("blob:x");
    expect(screen.getByText(/Downloaded/)).toBeInTheDocument();
    expect(readExportId()).toBeNull();
  });
});

describe("ExportSection endings", () => {
  setUp();

  it("reads a gone download as expired and offers a new copy", async () => {
    writeExportId(ID);
    api.getExport.mockResolvedValue(READY);
    api.downloadExport.mockRejectedValue(
      new PrivacyApiError(410, "/x", {
        code: "gone",
        retryAfterSeconds: null,
        title: null,
        detail: null,
      }),
    );
    render(<ExportSection />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    await flush();
    expect(screen.getByText("That copy is no longer available.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Prepare a new copy" })).toBeInTheDocument();
  });

  it("offers to try again after a failed copy", async () => {
    writeExportId(ID);
    api.getExport.mockResolvedValue(job("failed"));
    api.requestExport.mockResolvedValue(job("queued"));
    render(<ExportSection />);
    await flush();
    expect(screen.getByText("Your copy could not be prepared.")).toBeInTheDocument();
    expect(readExportId()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await flush();
    expect(api.requestExport).toHaveBeenCalledTimes(1);
  });

  it("forgets an unknown stored job and returns to the start", async () => {
    writeExportId(ID);
    api.getExport.mockRejectedValue(
      new PrivacyApiError(404, "/x", {
        code: "not_found",
        retryAfterSeconds: null,
        title: null,
        detail: null,
      }),
    );
    render(<ExportSection />);
    await flush();
    expect(screen.getByRole("button", { name: "Prepare my copy" })).toBeInTheDocument();
    expect(readExportId()).toBeNull();
  });
});

describe("ExportSection earlier copies", () => {
  setUp();

  it("lists earlier copies, newest first, and reads more on demand", async () => {
    api.listExports
      .mockResolvedValueOnce({ items: [job("expired")], nextCursor: "c2" })
      .mockResolvedValueOnce({
        items: [job("failed", { id: "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2e" })],
        nextCursor: null,
      });
    render(<ExportSection />);
    await flush();
    const list = screen.getByRole("list", { name: "Earlier copies" });
    expect(list).toHaveTextContent(/Requested .+ · No longer available/);
    fireEvent.click(screen.getByRole("button", { name: "Show earlier" }));
    await flush();
    expect(api.listExports).toHaveBeenLastCalledWith({ limit: 5, cursor: "c2" });
    expect(list).toHaveTextContent(/Could not be prepared/);
    expect(screen.queryByRole("button", { name: "Show earlier" })).toBeNull();
  });

  it("shows nothing until there is an earlier copy, then follows the new one", async () => {
    api.requestExport.mockResolvedValue(job("queued"));
    api.getExport.mockResolvedValue(job("queued"));
    render(<ExportSection />);
    await flush();
    expect(screen.queryByRole("list", { name: "Earlier copies" })).toBeNull();
    api.listExports.mockResolvedValue({ items: [job("queued")], nextCursor: null });
    fireEvent.click(screen.getByRole("button", { name: "Prepare my copy" }));
    await flush();
    expect(screen.getByRole("list", { name: "Earlier copies" })).toHaveTextContent(/Waiting/);
  });
});
