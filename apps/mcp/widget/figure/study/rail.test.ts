// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import type { ProjectSnapshot } from "../../../src/shared/types.js";
import type { HostPort } from "../../shared/host.js";
import { textFor } from "../../shared/i18n.js";
import { studyRail, versionsOf, type RailOptions } from "./rail.js";

const REF = { project: "calc", figure: 2, version: 1 };

const SNAPSHOT: ProjectSnapshot = {
  project: "calc",
  title: "Calculus",
  mode: "learn",
  localization: { locale: "en-US" },
  goal: "",
  nodes: [],
  view: "map",
  concepts: [{ id: "c1", key: "area", title: "Area", status: "practiced", figure: 2 }],
  figures: [
    { figure: 1, version: 1, title: "Riemann", state: "exploring" },
    { figure: 2, version: 3, title: "Lever", state: "question" },
  ],
};

function port(callTool: HostPort["callTool"]): HostPort {
  return {
    callTool,
    sendText: () => Promise.resolve(),
    updateContext: () => Promise.resolve(),
    requestDisplay: () => Promise.resolve(undefined),
    context: () => undefined,
    readResource: () => Promise.resolve(undefined),
  };
}

const TEXT = textFor({ locale: "en-US" });

const options = (callTool: HostPort["callTool"], over: Partial<RailOptions> = {}): RailOptions => ({
  text: TEXT,
  port: port(callTool),
  tour: document.createElement("section"),
  onOpen: () => undefined,
  onClose: () => undefined,
  ...over,
});

const flush = (): Promise<void> =>
  new Promise((r) => {
    setTimeout(r, 0);
  });

describe("study rail", () => {
  it("lists versions up to the latest the project knows", () => {
    expect(versionsOf(REF, SNAPSHOT.figures)).toEqual([1, 2, 3]);
    expect(versionsOf({ ...REF, version: 4 }, SNAPSHOT.figures)).toEqual([1, 2, 3, 4]);
    expect(versionsOf(REF, [])).toEqual([1]);
  });

  it("shows the project's figures with the open one current, and opens the one picked", async () => {
    const onOpen = vi.fn();
    const callTool = vi.fn(() => Promise.resolve({ structuredContent: SNAPSHOT }));
    const rail = studyRail(options(callTool, { onOpen }));
    rail.show(REF);
    expect(rail.el.textContent).toContain(TEXT.t("widget.loading"));
    await flush();
    const links = Array.from(rail.el.querySelectorAll<HTMLButtonElement>(".study-link"));
    expect(links.map((b) => b.getAttribute("aria-current"))).toEqual(["false", "true"]);
    links[0]?.click();
    expect(onOpen).toHaveBeenCalledWith(1, 1);
    rail.show({ ...REF, version: 2 });
    expect(callTool).toHaveBeenCalledTimes(1);
  });

  it("keeps the versions and tour when the project cannot be read", async () => {
    const tour = document.createElement("section");
    const rail = studyRail(options(() => Promise.reject(new Error("offline")), { tour }));
    rail.show(REF);
    await flush();
    expect(rail.el.querySelectorAll(".study-link")).toHaveLength(0);
    expect(rail.el.querySelectorAll(".study-versions button")).toHaveLength(1);
    expect(rail.el.contains(tour)).toBe(true);
  });
});
