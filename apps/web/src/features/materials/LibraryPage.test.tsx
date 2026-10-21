import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { t } from "../../i18n/t";
import { ApiError } from "../session/api/http";
import type { MaterialAccepted, MaterialView } from "./api/types";
import { UploadAbortedError } from "./api/uploadWithProgress";
import type { ProgressUploadOptions } from "./api/uploadWithProgress";
import { LibraryPage } from "./LibraryPage";
import { MATERIAL_MAX_BYTES } from "./materialMessages";
import { fakeApi, fileOf, hit, material } from "./testFakes";

function fileInput(): HTMLInputElement {
  return screen.getByTestId<HTMLInputElement>("material-file");
}

afterEach(() => {
  vi.useRealTimers();
});

/** One material in each status, including a failure code the page has no words for. */
function mixedStatusItems(): MaterialView[] {
  return [
    material(),
    material({ id: "m-2", title: "Queued notes", status: "queued", chunkCount: 0 }),
    material({
      id: "m-3",
      title: "Broken scan",
      status: "failed",
      failureCode: "not-utf8",
      chunkCount: 0,
    }),
    material({
      id: "m-4",
      title: "Odd file",
      status: "failed",
      failureCode: "mystery-code",
      chunkCount: 0,
    }),
  ];
}

describe("LibraryPage list", () => {
  it("invites a first upload when the library is empty, with no search yet", async () => {
    render(<LibraryPage api={fakeApi([])} />);
    expect(await screen.findByText(t("materials.list.empty"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("materials.add.pick") })).toBeInTheDocument();
    expect(screen.queryByRole("search")).not.toBeInTheDocument();
  });

  it("offers a retry when the list cannot load", async () => {
    const api = fakeApi([], {
      list: vi
        .fn()
        .mockRejectedValueOnce(new ApiError(500, "/materials"))
        .mockResolvedValue([material()]),
    });
    render(<LibraryPage api={api} />);
    expect(await screen.findByText(t("materials.list.error"))).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: t("page.retry") }));
    expect(await screen.findByText("Linear algebra notes")).toBeInTheDocument();
  });

  it("tells each status in words and never shows a raw failure code", async () => {
    render(<LibraryPage api={fakeApi(mixedStatusItems())} />);
    await screen.findByText("Linear algebra notes");
    expect(
      screen.getByText(t("materials.meta.passages", { n: 42 }), { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByText(t("materials.status.queued"))).toBeInTheDocument();
    expect(screen.getByText(t("materials.failure.notUtf8"))).toBeInTheDocument();
    expect(screen.getByText(t("materials.failure.generic"))).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/not-utf8|mystery-code/u);
  });

  it("polls while a material is being read and announces when it settles", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const reading = material({ status: "processing", chunkCount: 0 });
    const list = vi.fn().mockResolvedValueOnce([reading]).mockResolvedValue([material()]);
    render(<LibraryPage api={fakeApi([], { list })} />);
    expect(await screen.findByText(t("materials.status.processing"))).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(2100));
    expect(await screen.findByText(t("materials.status.ready"))).toBeInTheDocument();
    expect(
      screen.getByText(t("materials.settled.ready", { title: reading.title })),
    ).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(list).toHaveBeenCalledTimes(2);
  });
});

describe("LibraryPage upload", () => {
  it("shows progress, then adds the new material", async () => {
    let finish: (accepted: MaterialAccepted) => void = () => undefined;
    const upload = vi.fn((_file: File, options: ProgressUploadOptions) => {
      options.onProgress?.(0.5);
      return new Promise<MaterialAccepted>((resolve) => {
        finish = resolve;
      });
    });
    render(<LibraryPage api={fakeApi([], { upload })} />);
    await screen.findByText(t("materials.list.empty"));
    await userEvent.upload(fileInput(), fileOf("notes.pdf", 1000));
    expect(
      screen.getByText(t("materials.add.uploading", { name: "notes.pdf", percent: 50 })),
    ).toBeInTheDocument();
    const added = material({ id: "m-9", title: "notes.pdf", status: "queued", chunkCount: 0 });
    act(() => {
      finish({ created: true, material: added });
    });
    expect(
      await screen.findByText(t("materials.add.created", { name: "notes.pdf" })),
    ).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent("notes.pdf");
    expect(screen.getByRole("button", { name: t("materials.add.pick") })).toBeInTheDocument();
  });

  it("says calmly that a duplicate is already there and highlights the existing copy", async () => {
    const existing = material();
    const upload = vi.fn(() => Promise.resolve({ created: false, material: existing }));
    render(
      <LibraryPage
        api={fakeApi([existing, material({ id: "m-2", title: "Other" })], { upload })}
      />,
    );
    await screen.findByText("Other");
    await userEvent.upload(fileInput(), fileOf("copy.pdf", 1000));
    expect(
      await screen.findByText(t("materials.add.duplicate", { name: existing.title })),
    ).toBeInTheDocument();
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute("data-highlight", "true");
  });

  it("cancels an upload in flight", async () => {
    const upload = vi.fn(
      (_file: File, options: ProgressUploadOptions) =>
        new Promise<MaterialAccepted>((_resolve, reject) => {
          options.signal?.addEventListener("abort", () => {
            reject(new UploadAbortedError());
          });
        }),
    );
    render(<LibraryPage api={fakeApi([], { upload })} />);
    await userEvent.upload(fileInput(), fileOf("slow.pdf", 1000));
    await userEvent.click(screen.getByRole("button", { name: t("materials.add.cancel") }));
    expect(await screen.findByText(t("materials.add.cancelled"))).toBeInTheDocument();
  });
});

describe("LibraryPage upload rejections", () => {
  it("maps a rejection to a human message", async () => {
    const upload = vi.fn(() =>
      Promise.reject(
        new ApiError(415, "/materials", { code: "unsupported-type", retryAfterSeconds: null }),
      ),
    );
    render(<LibraryPage api={fakeApi([], { upload })} />);
    await userEvent.upload(fileInput(), fileOf("a.exe", 1000, "application/x-msdownload"));
    expect(await screen.findByText(t("materials.reject.unsupportedType"))).toBeInTheDocument();
  });

  it("refuses a file over 25 MB before sending anything", async () => {
    const api = fakeApi([]);
    render(<LibraryPage api={api} />);
    await userEvent.upload(fileInput(), fileOf("big.pdf", MATERIAL_MAX_BYTES + 1));
    expect(screen.getByText(t("materials.reject.tooLarge"))).toBeInTheDocument();
    expect(api.upload).not.toHaveBeenCalled();
  });
});

describe("LibraryPage import", () => {
  it("imports a git repository at a ref", async () => {
    const added = material({
      id: "m-7",
      title: "repo",
      kind: "code",
      origin: "git",
      status: "queued",
    });
    const importGit = vi.fn(() => Promise.resolve({ created: true, material: added }));
    render(<LibraryPage api={fakeApi([], { importGit })} />);
    await userEvent.click(screen.getByLabelText(t("materials.import.kindGit")));
    await userEvent.type(
      screen.getByLabelText(t("materials.import.gitUrl")),
      "https://github.com/a/b",
    );
    await userEvent.type(screen.getByLabelText(t("materials.import.ref")), "v1.2");
    await userEvent.click(screen.getByRole("button", { name: t("materials.import.submit") }));
    expect(importGit).toHaveBeenCalledWith({ url: "https://github.com/a/b", ref: "v1.2" });
    expect(
      await screen.findByText(t("materials.add.created", { name: "repo" })),
    ).toBeInTheDocument();
  });

  it("explains a rate limit with the wait", async () => {
    const importUrl = vi.fn(() =>
      Promise.reject(
        new ApiError(429, "/materials/url", { code: "rate-limited", retryAfterSeconds: 30 }),
      ),
    );
    render(<LibraryPage api={fakeApi([], { importUrl })} />);
    await userEvent.type(
      screen.getByLabelText(t("materials.import.url")),
      "https://example.org/page",
    );
    await userEvent.click(screen.getByRole("button", { name: t("materials.import.submit") }));
    expect(
      await screen.findByText(t("materials.reject.rateLimitedSeconds", { seconds: 30 })),
    ).toBeInTheDocument();
  });
});

describe("LibraryPage delete", () => {
  it("returns focus to Remove when the confirmation is cancelled", async () => {
    render(<LibraryPage api={fakeApi([material()])} />);
    const remove = await screen.findByRole("button", {
      name: t("materials.deleteNamed", { title: "Linear algebra notes" }),
    });
    await userEvent.click(remove);
    const panel = screen.getByRole("alertdialog");
    await userEvent.click(
      within(panel).getByRole("button", { name: t("materials.delete.cancel") }),
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(remove).toHaveFocus();
  });

  it("removes after confirming and moves focus to the list heading", async () => {
    const api = fakeApi([material()]);
    render(<LibraryPage api={api} />);
    await userEvent.click(
      await screen.findByRole("button", {
        name: t("materials.deleteNamed", { title: "Linear algebra notes" }),
      }),
    );
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: t("materials.delete.confirm"),
      }),
    );
    expect(api.remove).toHaveBeenCalledWith("m-1");
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: t("materials.list.heading") })).toHaveFocus();
    });
    expect(
      screen.getByText(t("materials.delete.done", { title: "Linear algebra notes" })),
    ).toBeInTheDocument();
    expect(screen.getByText(t("materials.list.empty"))).toBeInTheDocument();
  });
});

describe("LibraryPage search", () => {
  it("shows passages with their provenance, then a calm no-result line", async () => {
    const search = vi.fn().mockResolvedValueOnce([hit()]).mockResolvedValueOnce([]);
    render(<LibraryPage api={fakeApi([material()], { search })} />);
    const box = await screen.findByLabelText(t("materials.search.label"));
    expect(screen.getByText(t("materials.search.lead"))).toBeInTheDocument();
    await userEvent.type(box, "diagonalizable");
    await userEvent.click(screen.getByRole("button", { name: t("materials.search.submit") }));
    const source = `Linear algebra notes · Eigenvalues › Diagonalization · ${t("materials.search.page", { n: 12 })}`;
    expect(await screen.findByText(source)).toBeInTheDocument();
    expect(screen.getByText(hit().content)).toBeInTheDocument();
    await userEvent.clear(box);
    await userEvent.type(box, "topology");
    await userEvent.click(screen.getByRole("button", { name: t("materials.search.submit") }));
    expect(
      await screen.findByText(t("materials.search.none", { q: "topology" })),
    ).toBeInTheDocument();
  });
});
