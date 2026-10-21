import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app/App";
import { DesktopBoot } from "./app/DesktopBoot";
import "./design-system/index.css";
import { initApiRuntime, isTauriShell } from "./features/session/api/apiRuntime";
import { applyTheme, readTheme } from "./features/theme";
import { UI_LOCALE } from "./i18n/t";

const container = document.getElementById("root");
if (container === null) {
  throw new Error("Missing #root element in index.html");
}

document.documentElement.lang = UI_LOCALE;
// Before the first render, so a saved light or dark choice never flashes the other scheme.
applyTheme(readTheme());

const root = createRoot(container);
// Inside the desktop shell the local API may take a while to come up; in a browser this resolves at once.
if (isTauriShell()) {
  // The macOS window draws its traffic lights over the page (overlay title bar); the bars leave room for them.
  if (navigator.userAgent.includes("Mac")) document.documentElement.dataset.titlebar = "overlay";
  root.render(<DesktopBoot state="starting" />);
}
initApiRuntime().then(
  () => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  },
  () => {
    root.render(<DesktopBoot state="failed" />);
  },
);
