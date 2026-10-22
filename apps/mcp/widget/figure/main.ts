// Entry of `ui://aporia/figure`: connects to the host and hands every host event to the shell.
import { App } from "@modelcontextprotocol/ext-apps";

import { CONCEPTS_CSS } from "../shared/concepts.js";
import { hostPortOf, installThemeCss, prefersReducedMotion } from "../shared/host.js";
import { BASE_CSS, installCss } from "../shared/styles.js";
import { FigureShell } from "./shell.js";
import { STUDY_CSS } from "./study/rail.js";
import { FIGURE_CSS } from "./view/styles.js";

const app = new App({ name: "aporia-figure", version: "0.1.0" });
installThemeCss(document);
installCss(document, "aporia-base", BASE_CSS);
installCss(document, "aporia-figure", FIGURE_CSS + CONCEPTS_CSS + STUDY_CSS);
const shell = new FigureShell({
  doc: document,
  port: hostPortOf(app),
  reducedMotion: prefersReducedMotion(),
});
app.addEventListener("toolinput", () => {
  shell.input();
});
app.addEventListener("toolresult", (result) => {
  shell.result(result);
});
app.addEventListener("hostcontextchanged", () => {
  shell.hostChanged();
});
app.onteardown = () => {
  shell.teardown();
  return {};
};
void app.connect().then(() => {
  shell.hostChanged();
});
