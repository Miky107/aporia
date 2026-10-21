import type { MockInstance } from "vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sceneAnchorId, SHOW_FIGURE_EVENT } from "../scenes/sceneAnchor";
import { FLASH_CLASS, FLASH_MS, goToScene } from "./goToScene";
import { createMapPanelStore, mapPanelStore } from "./mapPanelStore";

const MOMENT_ID = "9f1f6a4e-2c3d-4e5f-8a9b-0c1d2e3f4a5b";

function mountScene(): HTMLElement {
  const article = document.createElement("article");
  article.id = sceneAnchorId(MOMENT_ID);
  article.tabIndex = -1;
  document.body.append(article);
  return article;
}

function stubMatchMedia(matches: boolean): void {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

describe("goToScene", () => {
  let scrollIntoView: MockInstance<Element["scrollIntoView"]>;

  beforeEach(() => {
    vi.useFakeTimers();
    scrollIntoView = vi
      .spyOn(Element.prototype, "scrollIntoView")
      .mockImplementation(() => undefined);
    mapPanelStore.setState({ open: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it("scrolls the card into view, flashes it and moves focus there", () => {
    const article = mountScene();

    goToScene(MOMENT_ID);

    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: "start" }));
    expect(article).toHaveClass(FLASH_CLASS);
    expect(document.activeElement).toBe(article);
    vi.advanceTimersByTime(FLASH_MS);
    expect(article).not.toHaveClass(FLASH_CLASS);
  });

  it("finds the card of a later figure and asks it to show that figure", () => {
    const article = document.createElement("article");
    article.dataset.moments = `first-figure ${MOMENT_ID}`;
    article.tabIndex = -1;
    document.body.append(article);
    const shown = vi.fn();
    article.addEventListener(SHOW_FIGURE_EVENT, (event) => {
      shown((event as CustomEvent<string>).detail);
    });

    goToScene(MOMENT_ID);

    expect(shown).toHaveBeenCalledWith(MOMENT_ID);
    expect(document.activeElement).toBe(article);
  });

  it("does nothing when the figure is not on the page", () => {
    goToScene(MOMENT_ID);

    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("closes the sheet only in the narrow layout", () => {
    mountScene();
    stubMatchMedia(false);
    goToScene(MOMENT_ID);
    expect(mapPanelStore.getState().open).toBe(true);

    stubMatchMedia(true);
    goToScene(MOMENT_ID);
    expect(mapPanelStore.getState().open).toBe(false);
  });
});

describe("createMapPanelStore", () => {
  it("starts with the given open state and toggles", () => {
    const store = createMapPanelStore(false);
    expect(store.getState().open).toBe(false);

    store.getState().toggle();
    expect(store.getState().open).toBe(true);

    store.getState().close();
    expect(store.getState().open).toBe(false);
  });
});
