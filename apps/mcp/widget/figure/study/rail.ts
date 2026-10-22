// The study rail of the fullscreen figure (docs/mockups/escenas-v2): the project's comprehension map with the current
// figure's concept ringed, the project's figures, the versions of this one, and the full tour. Fed by `project_get`;
// when that fails the rail keeps the tour and versions it can show without it.
import { TOOL, type FigureRef, type ProjectSnapshot } from "../../../src/shared/types.js";
import { conceptLegend, conceptMap } from "../../shared/concepts.js";
import { button, el, mount } from "../../shared/dom.js";
import type { HostPort } from "../../shared/host.js";
import type { Text } from "../../shared/i18n.js";
import { projectOf } from "../../shared/tool-result.js";

export interface RailOptions {
  readonly text: Text;
  readonly port: HostPort;
  /** The full tour bar; the rail only places it. */
  readonly tour: HTMLElement;
  readonly onOpen: (figure: number, version: number) => void;
  readonly onClose: () => void;
}

export interface StudyRail {
  readonly el: HTMLElement;
  /** Marks `ref` as current; reads the project when it is new or when `refresh` is set (after a commit). */
  show(ref: FigureRef, refresh?: boolean): void;
}

type Figures = ProjectSnapshot["figures"];

/** Versions 1…latest of `ref.figure`; the project's latest when it knows a later one. O(versions). */
export function versionsOf(ref: FigureRef, figures: Figures): number[] {
  const latest = Math.max(ref.version, figures.find((f) => f.figure === ref.figure)?.version ?? 0);
  return Array.from({ length: latest }, (_, i) => i + 1);
}

function section(title: string, body: HTMLElement): HTMLElement {
  return el("section", { class: "study-section" }, [
    el("h3", { class: "study-title", text: title }),
    body,
  ]);
}

function figureList(ref: FigureRef, figures: Figures, o: RailOptions): HTMLElement {
  if (figures.length === 0) return el("p", { class: "muted", text: o.text.t("widget.empty") });
  return el(
    "ol",
    { class: "study-figures" },
    figures.map((f) => {
      const label = `${o.text.t("widget.figure", { n: f.figure })} · ${f.title}`;
      const b = button(
        label,
        () => {
          o.onOpen(f.figure, f.version);
        },
        { class: "study-link" },
      );
      b.append(el("span", { class: "muted", text: o.text.t(`widget.state.${f.state}`) }));
      b.setAttribute("aria-current", String(f.figure === ref.figure));
      return el("li", {}, [b]);
    }),
  );
}

function versionList(ref: FigureRef, figures: Figures, o: RailOptions): HTMLElement {
  return el(
    "div",
    {
      class: "seg study-versions",
      attrs: { role: "group", "aria-label": o.text.t("widget.versions") },
    },
    versionsOf(ref, figures).map((v) => {
      const b = button(
        o.text.t("widget.version", { n: v }),
        () => {
          o.onOpen(ref.figure, v);
        },
        { class: "seg-btn" },
      );
      b.setAttribute("aria-current", String(v === ref.version));
      return b;
    }),
  );
}

export function studyRail(o: RailOptions): StudyRail {
  const t = o.text.t;
  const body = el("div", { class: "study-body" });
  const close = button("×", o.onClose, {
    class: "quiet study-close",
    attrs: { "aria-label": t("widget.close") },
  });
  const head = el("div", { class: "study-head" }, [
    el("h2", { class: "study-heading", text: t("widget.map") }),
    close,
  ]);
  const root = el("div", { class: "study-inner" }, [
    el("div", { class: "grab", attrs: { "aria-hidden": "true" } }),
    head,
    body,
  ]);
  let snapshot: ProjectSnapshot | undefined;
  let current: FigureRef | undefined;
  const render = (): void => {
    if (!current) return;
    const ref = current;
    const figures = snapshot?.figures ?? [];
    const map = snapshot
      ? el("div", { class: "study-map" }, [
          conceptMap(snapshot.concepts, { text: o.text, current: ref.figure }),
          conceptLegend(o.text),
        ])
      : el("p", { class: "muted", text: t("widget.loading") });
    mount(
      body,
      map,
      section(t("widget.figures"), figureList(ref, figures, o)),
      section(t("widget.versions"), versionList(ref, figures, o)),
      o.tour,
    );
  };
  const load = async (project: string): Promise<void> => {
    const res = await o.port.callTool(TOOL.projectGet, { project }).catch(() => undefined);
    snapshot = (res ? projectOf(res) : undefined) ?? {
      ...emptySnapshot(project),
      localization: { locale: o.text.locale },
    };
    render();
  };
  return {
    el: root,
    show: (ref, refresh = false) => {
      const fetch = refresh || current?.project !== ref.project || snapshot === undefined;
      current = ref;
      render();
      if (fetch) void load(ref.project);
    },
  };
}

/** What the rail shows when the project cannot be read: no concepts, no figures. */
function emptySnapshot(project: string): Omit<ProjectSnapshot, "localization"> {
  return {
    project,
    title: "",
    mode: "learn",
    goal: "",
    concepts: [],
    nodes: [],
    figures: [],
    view: "map",
  };
}

export const STUDY_CSS = `
.study { flex-direction: column; background: var(--scene-surface-2); border-right: 1px solid var(--scene-line);
  height: 100vh; position: sticky; top: 0; overflow: auto; }
.study-inner { display: flex; flex-direction: column; gap: 16px; padding: 16px; }
.study-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.study-heading { font-size: 12.5px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--scene-text-muted); }
.study-close, .grab { display: none; }
.study-body { display: flex; flex-direction: column; gap: 24px; }
.study-map { display: flex; flex-direction: column; gap: 16px; }
.study-section { display: flex; flex-direction: column; gap: 8px; }
.study-title { font-size: 12.5px; font-weight: 600; color: var(--scene-text-muted); }
.study-figures { display: flex; flex-direction: column; gap: 4px; }
.study-link { width: 100%; justify-content: space-between; border-radius: 10px; font-weight: 500; text-align: left; }
.study-versions .btn { min-width: 44px; padding: 0 12px; }
@media (max-width: 760px) {
  .study { height: auto; position: fixed; top: auto; }
  .study-close { display: inline-flex; }
  .grab { display: block; width: 40px; height: 4px; border-radius: 2px; background: var(--scene-line); margin: 0 auto; }
}
`;
