// The project widget (`ui://aporia/project`): renders the `aporia_project` result inline, opens to fullscreen with one
// tab per view, and reads each further view through the app-only `project_get`. Read-only: it never edits the project;
// opening a figure asks the chat for it.
import type { McpUiDisplayMode } from "@modelcontextprotocol/ext-apps";

import {
  TOOL,
  type Localization,
  type ProjectSnapshot,
  type ProjectView,
} from "../../src/shared/types.js";
import { button, el, mount } from "../shared/dom.js";
import { applyHostContext, canDisplay, type HostPort } from "../shared/host.js";
import { applyLocale, localizationOf, textFor, type Text } from "../shared/i18n.js";
import { projectOf, type ToolResultLike } from "../shared/tool-result.js";
import { PANEL_ID, tabId, tabList } from "./tabs.js";
import { inlineView, panelOf, projectHeader, projectTitle, type ViewOptions } from "./views.js";

export interface ProjectShellOptions {
  readonly doc: Document;
  readonly port: HostPort;
}

type Status = "loading" | "ready" | "error";

export class ProjectShell {
  private readonly root: HTMLElement;
  private text: Text;
  private textKey = "";
  private status: Status = "loading";
  private mode: McpUiDisplayMode = "inline";
  private view: ProjectView = "map";
  /** Snapshots by view; the nodes differ per view, the rest is shared. */
  private readonly views = new Map<ProjectView, ProjectSnapshot>();
  private pending: ProjectView | undefined;
  private seq = 0;
  private focusTab = false;

  constructor(private readonly o: ProjectShellOptions) {
    this.text = textFor(localizationOf(undefined, o.port.context()?.locale));
    this.root = el("main", { class: "proj" });
    o.doc.body.replaceChildren(this.root);
    this.render();
  }

  /** An `aporia_project` (or `project_get`) result: it replaces every cached view. */
  result(result: ToolResultLike): void {
    const snap = projectOf(result);
    this.seq += 1;
    this.pending = undefined;
    this.views.clear();
    if (!snap) {
      this.status = "error";
      this.render();
      return;
    }
    this.status = "ready";
    this.view = snap.view;
    this.views.set(snap.view, snap);
    this.retext(snap.localization);
    this.render();
  }

  hostChanged(): void {
    const ctx = this.o.port.context();
    applyHostContext(this.o.doc, ctx);
    this.retext(this.current()?.localization);
    this.setMode(ctx?.displayMode ?? this.mode);
  }

  teardown(): void {
    this.seq += 1;
  }

  /** Any snapshot: the one of the current view, else the first read. */
  private current(): ProjectSnapshot | undefined {
    return this.views.get(this.view) ?? this.views.values().next().value;
  }

  private retext(given: Localization | undefined): void {
    const localization = localizationOf(given, this.o.port.context()?.locale);
    const key = JSON.stringify(localization);
    if (key === this.textKey) return;
    this.textKey = key;
    this.text = textFor(localization);
    applyLocale(this.o.doc, this.text.locale);
  }

  private setMode(mode: McpUiDisplayMode): void {
    this.mode = mode;
    this.o.doc.documentElement.dataset["display"] = mode;
    this.render();
  }

  private display(mode: McpUiDisplayMode): void {
    void this.o.port.requestDisplay(mode).then((granted) => {
      if (granted) this.setMode(granted);
    });
  }

  private options(): ViewOptions {
    return {
      text: this.text,
      onOpenFigure: (figure) => {
        void this.o.port.sendText(this.text.t("widget.openFigureMessage", { n: figure }));
      },
    };
  }

  private select(view: ProjectView): void {
    this.view = view;
    this.focusTab = true;
    const snap = this.current();
    if (snap)
      void this.o.port.updateContext(
        `Project ${snap.project}: the person is looking at the ${view} view.`,
      );
    if (this.views.has(view) || !snap) this.render();
    else void this.load(snap.project, view);
  }

  private async load(project: string, view: ProjectView): Promise<void> {
    this.seq += 1;
    const seq = this.seq;
    this.pending = view;
    this.render();
    const res = await this.o.port
      .callTool(TOOL.projectGet, { project, view })
      .catch(() => undefined);
    if (seq !== this.seq) return;
    this.pending = undefined;
    const snap = res ? projectOf(res) : undefined;
    if (snap) this.views.set(view, snap);
    this.render();
  }

  private render(): void {
    const snap = this.current();
    if (this.status === "error" || (this.status === "ready" && !snap)) {
      mount(this.root, el("p", { class: "proj-error", text: this.text.t("widget.projectError") }));
      return;
    }
    if (!snap) {
      mount(
        this.root,
        el("div", {
          class: "skeleton proj-skeleton",
          attrs: { "aria-busy": "true", "aria-label": this.text.t("widget.projectLoading") },
        }),
      );
      return;
    }
    if (this.mode === "fullscreen") this.renderFull(snap);
    else this.renderInline(snap);
  }

  private renderInline(snap: ProjectSnapshot): void {
    const ctx = this.o.port.context();
    const open = canDisplay(ctx, "fullscreen")
      ? el("div", { class: "actions" }, [
          button(
            this.text.t("widget.openProject"),
            () => {
              this.display("fullscreen");
            },
            { class: "primary" },
          ),
        ])
      : undefined;
    this.root.setAttribute("aria-label", projectTitle(snap));
    mount(this.root, inlineView(snap, this.options()), open);
  }

  private renderFull(snap: ProjectSnapshot): void {
    const t = this.text.t;
    const shown = this.views.get(this.view);
    const back = button(
      t("widget.inline"),
      () => {
        this.display("inline");
      },
      { class: "quiet" },
    );
    const panel = el(
      "section",
      {
        class: "proj-panel",
        attrs: {
          id: PANEL_ID,
          role: "tabpanel",
          "aria-labelledby": tabId(this.view),
          "aria-busy": String(this.pending === this.view),
          tabindex: 0,
        },
      },
      [
        shown
          ? panelOf(this.view, shown, this.options())
          : el("p", {
              class: "muted",
              text: t(this.pending ? "widget.projectLoading" : "widget.projectError"),
            }),
      ],
    );
    const bar = el("div", { class: "proj-bar" }, [projectHeader(snap, this.text), back]);
    mount(
      this.root,
      el("div", { class: "proj-full" }, [
        bar,
        tabList(this.view, this.text, (v) => {
          this.select(v);
        }),
        panel,
      ]),
    );
    if (this.focusTab) this.o.doc.getElementById(tabId(this.view))?.focus();
    this.focusTab = false;
  }
}
