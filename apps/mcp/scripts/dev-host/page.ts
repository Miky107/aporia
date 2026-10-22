// The dev host's page. PageHost runs in the browser: it is sent as its own source text, so it uses nothing from this
// module at run time. It plays the host side of the MCP Apps bridge for the figure view in its iframe. It offers no
// `ui/message`: the view never writes in the conversation, and a call would show up as an error in the log.
import type { Json } from "./fixtures.js";

interface PageConfig {
  readonly fixtures: Readonly<Record<string, { readonly label: string }>>;
}

interface Rpc {
  readonly id?: number | string;
  readonly method?: string;
  readonly params?: Json;
}

class PageHost {
  private static readonly DEFAULTS: Readonly<Record<string, string>> = {
    fixture: "riemann",
    revealed: "no",
    theme: "light",
    width: "desktop",
    display: "inline",
    assets: "stdio",
    locale: "en-US",
    chrome: "1",
  };
  private static readonly MODES = ["inline", "fullscreen", "pip"];
  private readonly q = new URLSearchParams(location.search);
  private readonly cfg: PageConfig;
  private readonly frame: HTMLIFrameElement;
  private readonly log: HTMLOListElement;
  private height = 320;
  private shown: unknown;

  constructor(private readonly doc: Document) {
    this.cfg = JSON.parse(doc.getElementById("config")?.textContent ?? "{}") as PageConfig;
    this.frame = doc.createElement("iframe");
    this.log = doc.createElement("ol");
    const fx = this.cfg.fixtures[this.get("fixture")];
    this.frame.title = fx?.label ?? "view";
    this.frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
    window.addEventListener("message", (e) => {
      this.onMessage(e);
    });
    doc.getElementById("bar")?.append(...this.controls(), ...this.updates());
    doc.getElementById("stage")?.append(this.frame);
    doc.getElementById("log")?.append(this.log);
    this.layout();
    this.frame.src = `/widget/figure.html?assets=${this.get("assets")}`;
  }

  private get(key: string): string {
    return this.q.get(key) ?? PageHost.DEFAULTS[key] ?? "";
  }

  private controls(): HTMLElement[] {
    const choices: Readonly<Record<string, readonly string[]>> = {
      fixture: Object.keys(this.cfg.fixtures),
      revealed: ["no", "yes"],
      theme: ["light", "dark"],
      width: ["390", "desktop"],
      assets: ["stdio", "http"],
    };
    return Object.entries(choices).map(([key, options]) => {
      const select = this.doc.createElement("select");
      select.name = key;
      for (const o of options)
        select.add(new Option(key === "fixture" ? (this.cfg.fixtures[o]?.label ?? o) : o, o));
      select.value = this.get(key);
      select.addEventListener("change", () => {
        this.set(key, select.value);
      });
      const label = this.doc.createElement("label");
      label.append(key, " ", select);
      return label;
    });
  }

  /** Buttons that play aporia_update while the view is open: the view's poll reads the change and applies it in place. */
  private updates(): HTMLElement[] {
    return ["reveal", "set", "focus", "patch"].map((action) => {
      const b = this.doc.createElement("button");
      b.type = "button";
      b.textContent = `update: ${action}`;
      b.addEventListener("click", () => {
        void this.update(action);
      });
      return b;
    });
  }

  /** URL `autoreveal=3` (or autoset, autofocus, autopatch) plays that update after so many seconds. */
  private scheduleAutos(): void {
    for (const action of ["reveal", "set", "focus", "patch"]) {
      const secs = Number(this.q.get(`auto${action}`) ?? "");
      if (secs > 0)
        setTimeout(() => {
          void this.update(action);
        }, secs * 1000);
    }
  }

  private async update(action: string): Promise<void> {
    const body = JSON.stringify({ ...(this.shown as Json), action });
    const res = (await (await fetch("/update", { method: "POST", body })).json()) as {
      content?: { text?: string }[];
    };
    this.say("aporia_update", res.content?.[0]?.text ?? action);
  }

  /** Theme, width and display (granted to Expand) change the host context live; anything else reopens the view. */
  private set(key: string, value: string): void {
    this.q.set(key, value);
    history.replaceState(null, "", `?${this.q.toString()}`);
    if (!["theme", "width", "display"].includes(key)) {
      location.reload();
      return;
    }
    const select = this.doc.querySelector<HTMLSelectElement>(`select[name="${key}"]`);
    if (select) select.value = value;
    this.layout();
    this.notify("ui/notifications/host-context-changed", this.context());
  }

  private layout(): void {
    const root = this.doc.documentElement;
    root.dataset["theme"] = this.get("theme");
    root.dataset["display"] = this.get("display");
    root.dataset["chrome"] = this.get("chrome");
    root.dataset["width"] = this.get("width");
    root.style.setProperty(
      "--bar",
      `${String(this.doc.getElementById("bar")?.offsetHeight ?? 0)}px`,
    );
    this.frame.style.height =
      this.get("display") === "fullscreen" ? "" : `${String(this.height)}px`;
  }

  private context(): Json {
    return {
      theme: this.get("theme"),
      displayMode: this.get("display"),
      availableDisplayModes: PageHost.MODES,
      locale: this.get("locale"),
      platform: "web",
    };
  }

  private onMessage(e: MessageEvent): void {
    if (e.source !== this.frame.contentWindow) return;
    const msg = e.data as Rpc;
    if (msg.method === undefined) return;
    const method = msg.method;
    const params = msg.params ?? {};
    const id = msg.id;
    if (id === undefined) {
      this.onNotice(method, params);
      return;
    }
    Promise.resolve()
      .then(() => this.answer(method, params))
      .then(
        (result) => {
          this.post({ jsonrpc: "2.0", id, result });
        },
        (error: unknown) => {
          this.post({ jsonrpc: "2.0", id, error: { code: -32601, message: String(error) } });
        },
      );
  }

  private answer(method: string, p: Json): unknown {
    switch (method) {
      case "ui/initialize":
        return {
          protocolVersion: p["protocolVersion"],
          hostInfo: { name: "aporia-dev-host", version: "0.0.0" },
          hostContext: this.context(),
          hostCapabilities: {
            openLinks: {},
            serverTools: {},
            serverResources: {},
            logging: {},
            updateModelContext: { text: {} },
          },
        };
      case "tools/call":
        return this.tool(p);
      case "resources/read":
        return this.resource(String(p["uri"]));
      case "ui/request-display-mode":
        return { mode: this.display(String(p["mode"])) };
      case "ui/update-model-context":
      case "ui/open-link":
        this.say(method, JSON.stringify(p));
        return {};
      case "ping":
        return {};
      default:
        throw new Error(`Method not found: ${method}`);
    }
  }

  private onNotice(method: string, p: Json): void {
    if (method === "ui/notifications/initialized") void this.start();
    else if (method === "ui/notifications/size-changed" && typeof p["height"] === "number") {
      this.height = Math.ceil(p["height"]);
      this.layout();
    } else this.say(method, JSON.stringify(p));
  }

  private async start(): Promise<void> {
    const q = new URLSearchParams({
      fixture: this.get("fixture"),
      revealed: this.get("revealed"),
      assets: this.get("assets"),
    });
    const show = (await (await fetch(`/show?${q.toString()}`)).json()) as {
      input: unknown;
      result: unknown;
    };
    // URL-only `meta=0` plays a host that drops the result's `_meta` (the view must read the figure back itself);
    // `meta=none` one that hands the view nothing at all (it reads back the figure the server showed last).
    const meta = new URLSearchParams(location.search).get("meta");
    if (meta !== "none") {
      this.notify("ui/notifications/tool-input", { arguments: show.input });
      const result = meta === "0" ? { ...(show.result as Json), _meta: undefined } : show.result;
      this.notify("ui/notifications/tool-result", result);
    }
    this.shown = show.input;
    this.scheduleAutos();
  }

  private async tool(p: Json): Promise<unknown> {
    this.say("tools/call", `${String(p["name"])} ${JSON.stringify(p["arguments"])}`);
    const body = JSON.stringify({
      ...p,
      revealed: this.get("revealed"),
      assets: this.get("assets"),
    });
    return (await (await fetch("/tool", { method: "POST", body })).json()) as unknown;
  }

  private async resource(uri: string): Promise<unknown> {
    const res = await fetch(`/widget/assets/${uri.slice(uri.lastIndexOf("/") + 1)}`);
    if (!res.ok) throw new Error(`No resource ${uri}`);
    this.say("resources/read", uri);
    return { contents: [{ uri, mimeType: "text/javascript", text: await res.text() }] };
  }

  private display(mode: string): string {
    const granted = PageHost.MODES.includes(mode) ? mode : this.get("display");
    this.set("display", granted);
    return granted;
  }

  private post(msg: Json): void {
    this.frame.contentWindow?.postMessage(msg, "*");
  }

  private notify(method: string, params: unknown): void {
    this.post({ jsonrpc: "2.0", method, params });
  }

  private say(kind: string, text: string): void {
    const item = this.doc.createElement("li");
    item.textContent = `${new Date().toISOString().slice(11, 19)} ${kind} ${text}`;
    this.log.prepend(item);
    console.info(`[host] ${kind} ${text}`);
  }
}

const PAGE_CSS = `
:root { color-scheme: light; --bg: #f5f4ef; --ink: #1f1e1d; --line: #dedcd3; font: 13px/1.4 system-ui, sans-serif; }
:root[data-theme="dark"] { color-scheme: dark; --bg: #262624; --ink: #ecebe6; --line: #3d3c38; }
body { margin: 0; background: var(--bg); color: var(--ink); }
#bar { position: sticky; top: 0; z-index: 3; display: flex; flex-wrap: wrap; gap: 8px 16px; padding: 8px 16px; background: var(--bg);
  border-bottom: 1px solid var(--line); }
#stage, #log { width: 760px; max-width: 100%; margin: 24px auto; }
:root[data-width="390"] #stage { width: 390px; }
iframe { display: block; width: 100%; border: 1px solid var(--line); border-radius: 12px; background: transparent; }
:root[data-display="fullscreen"] iframe { position: fixed; inset: var(--bar) auto 0 0; width: 100vw; height: calc(100vh - var(--bar)); border: 0;
  border-radius: 0; z-index: 2; }
:root[data-display="pip"] iframe { position: fixed; right: 16px; bottom: 16px; width: min(360px, calc(100vw - 32px)); max-height: 50vh; z-index: 2; }
#log ol { list-style: none; margin: 0; padding: 0; max-height: 240px; overflow: auto; font: 12px/1.5 ui-monospace, monospace; }
:root[data-chrome="0"] #bar, :root[data-chrome="0"] #log { display: none; }
:root[data-chrome="0"] #stage { margin: 0; }
:root[data-chrome="0"] iframe { border: 0; border-radius: 0; }
:root[data-chrome="0"] { --bar: 0px; }
:root[data-width="390"][data-display="fullscreen"] iframe { width: 390px; }
`;

/** `</script` or `<!--` in the inline page script would end it early; `\x3C` reads as `<` where they can occur. */
const inlineSafe = (js: string): string => js.replace(/<(?=!--|\/script)/gi, "\\x3C");

/** The host page for `fixtures` (id → toolbar label). */
export function pageHtml(fixtures: PageConfig["fixtures"]): string {
  const config: PageConfig = { fixtures };
  // tsx keeps function names with a `__name` helper the browser lacks; an identity stands in for it.
  const script = inlineSafe(
    `var __name = (f) => f;\n${PageHost.toString()}\nnew PageHost(document);`,
  );
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    `<title>Aporia dev host</title><style>${PAGE_CSS}</style></head><body><header id="bar"></header><div id="stage"></div>`,
    `<section id="log"></section><script type="application/json" id="config">${JSON.stringify(config).replace(/</g, "\\u003c")}</script>`,
    `<script>${script}</script></body></html>`,
  ].join("");
}
