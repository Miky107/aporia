import {
  installThemeCss,
  onSchemeChange,
  prefersReducedMotion,
  type HostPort,
} from "../shared/host.js";
import { BASE_CSS, installCss } from "../shared/styles.js";
import { FigureShell } from "./shell.js";
import { FIGURE_CSS } from "./view/styles.js";

const port: HostPort = {
  callTool: () => Promise.resolve({ structuredContent: { unchanged: true } }),
  updateContext: () => Promise.resolve(undefined),
  requestDisplay: () => Promise.resolve(undefined),
  context: () => undefined,
  readResource: () => Promise.resolve(undefined),
};

const data = document.getElementById("aporia-state");
if (!data?.textContent) throw new Error("Missing figure state");

installThemeCss(document);
installCss(document, "aporia-base", BASE_CSS);
installCss(document, "aporia-figure", FIGURE_CSS);
const shell = new FigureShell({
  doc: document,
  port,
  reducedMotion: prefersReducedMotion(),
  offline: true,
});
shell.hostChanged();
shell.result({ structuredContent: JSON.parse(data.textContent) as unknown });
document.getElementById("aporia-boot")?.remove();
onSchemeChange(() => {
  shell.hostChanged();
});
