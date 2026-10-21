import { vi } from "vitest";

import type { MaterialHit, MaterialView } from "./api/types";
import type { LibraryApi } from "./libraryApi";

export function material(overrides: Partial<MaterialView> = {}): MaterialView {
  return {
    id: "m-1",
    title: "Linear algebra notes",
    kind: "pdf",
    origin: "upload",
    originUrl: null,
    mime: "application/pdf",
    sizeBytes: 2_400_000,
    status: "ready",
    failureCode: null,
    chunkCount: 42,
    summary: null,
    outline: [],
    createdAt: "2026-10-18T09:30:00.000Z",
    ...overrides,
  };
}

export function hit(overrides: Partial<MaterialHit> = {}): MaterialHit {
  return {
    materialId: "m-1",
    chunkId: "c-1",
    title: "Linear algebra notes",
    sectionPath: ["Eigenvalues", "Diagonalization"],
    page: 12,
    content: "A matrix is diagonalizable when it has a full set of independent eigenvectors.",
    score: 0.82,
    ...overrides,
  };
}

/** A LibraryApi whose every method is a spy; list resolves to `items` unless overridden. */
export function fakeApi(
  items: readonly MaterialView[] = [],
  overrides: Partial<LibraryApi> = {},
): LibraryApi {
  return {
    list: vi.fn(() => Promise.resolve(items)),
    upload: vi.fn(() => Promise.reject(new Error("upload not stubbed"))),
    importUrl: vi.fn(() => Promise.reject(new Error("importUrl not stubbed"))),
    importGit: vi.fn(() => Promise.reject(new Error("importGit not stubbed"))),
    remove: vi.fn(() => Promise.resolve()),
    search: vi.fn(() => Promise.resolve([])),
    ...overrides,
  };
}

/** A file whose reported size can exceed what the test actually allocates. */
export function fileOf(name: string, size: number, type = "application/pdf"): File {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}
