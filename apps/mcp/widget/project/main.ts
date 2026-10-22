// Entry of `ui://aporia/project`: connects to the host and hands every host event to the project shell.
import { App } from "@modelcontextprotocol/ext-apps";

import { CONCEPTS_CSS } from "../shared/concepts.js";
import { hostPortOf, installThemeCss } from "../shared/host.js";
import { BASE_CSS, installCss } from "../shared/styles.js";
import { ProjectShell } from "./shell.js";
import { PROJECT_CSS } from "./styles.js";

const app = new App({ name: "aporia-project", version: "0.1.0" });
installThemeCss(document);
installCss(document, "aporia-base", BASE_CSS);
installCss(document, "aporia-project", PROJECT_CSS + CONCEPTS_CSS);
const shell = new ProjectShell({ doc: document, port: hostPortOf(app) });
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
