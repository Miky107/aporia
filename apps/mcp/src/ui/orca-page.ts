import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { packageRoot } from "../guide/playbooks.js";
import type { FigureStateResult } from "../shared/types.js";

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export async function interactiveOrcaPage(state: FigureStateResult): Promise<string> {
  const root = packageRoot(fileURLToPath(import.meta.url));
  const script = await readFile(join(root, "dist", "widget", "orca.js.gz")).catch(
    (error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === "ENOENT")
        throw new Error("Orca viewer missing: run pnpm --dir apps/mcp build:widget");
      throw error;
    },
  );
  const json = JSON.stringify(state).replaceAll("<", "\\u003c");
  return `<!doctype html>
<html lang="${escapeHtml(state.localization.locale)}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(state.title)}</title>
<style>
body{margin:0;color:var(--foreground,#171717);font-family:var(--font-sans,system-ui)}
#aporia-boot{padding:1rem;margin:0}
.fig-app{max-width:760px;margin-inline:auto}
:root[data-platform="web"]{
 --scene-surface:var(--card,var(--aporia-base-surface));--scene-ink:var(--foreground,var(--aporia-base-ink));
 --scene-line:var(--border,var(--aporia-base-line));--scene-text-muted:var(--muted-foreground,var(--aporia-base-muted));
}
html{--aporia-base-surface:#fff;--aporia-base-ink:#141a21;--aporia-base-line:#dde3e8;--aporia-base-muted:#5b6670}
html[data-theme="dark"]{--aporia-base-surface:#1b1f24;--aporia-base-ink:#e8ecef;--aporia-base-line:#343b43;--aporia-base-muted:#a9b3bc}
</style></head><body>
<p id="aporia-boot" role="status">${escapeHtml(state.title)}</p>
<script type="application/json" id="aporia-state">${json}</script>
<script type="application/octet-stream" id="aporia-viewer">${script.toString("base64")}</script>
<script>
function showBootError(error) {
  const boot = document.getElementById("aporia-boot");
  if (!boot) return;
  boot.setAttribute("role", "alert");
  boot.textContent += " — " + error.message;
}
addEventListener("error", (event) => showBootError(event), {once: true});
(async () => {
  const viewer = document.getElementById("aporia-viewer");
  const bytes = Uint8Array.from(atob(viewer.textContent), (c) => c.charCodeAt(0));
  const js = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  const entry = document.createElement("script");
  entry.textContent = js;
  document.body.append(entry);
  viewer.remove();
})().catch(showBootError);
</script></body></html>
`;
}
