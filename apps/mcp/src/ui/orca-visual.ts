import { renderScene } from "@aporia/scene-runtime";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { figureEntry } from "../domain/figures.js";
import type { FigureVersion, ProjectFile } from "../domain/types.js";
import type { ProjectStore } from "../ports/store.js";
import { ensureRenderers } from "../scenes/renderers.js";
import { liveShown } from "../tools/figure-live.js";
import { figureView } from "../tools/figure-view.js";
import { interactiveOrcaPage } from "./orca-page.js";

const MAX_BYTES = 512_000;

function figureNumber(value: string | undefined): number {
  const number = Number(value);
  if (!/^[1-9]\d*$/.test(value ?? "") || !Number.isSafeInteger(number))
    throw new Error("usage: aporia --orca-visual PROJECT FIGURE [VERSION]");
  return number;
}

export async function orcaVisual(
  store: ProjectStore,
  scratch: string | undefined,
  args: readonly string[],
): Promise<string> {
  const [project, figureArg, versionArg] = args;
  if (!project || args.length > 3)
    throw new Error("usage: aporia --orca-visual PROJECT FIGURE [VERSION]");
  const figure = figureNumber(figureArg);
  const requested = versionArg === undefined ? undefined : figureNumber(versionArg);
  if (!scratch || !isAbsolute(scratch))
    throw new Error("run this command in the Orca chat with ORCA_CHAT_SCRATCH_DIR set");

  const { saved, version } = await store.transact(project, async (tx) => {
    const saved = await tx.load();
    const number = requested ?? (saved && figureEntry(saved, figure)?.latest);
    const version = number === undefined ? undefined : await tx.loadFigure(figure, number);
    if (!saved || !version)
      throw new Error(
        `figure ${String(figure)} was not found in project ${project} at the requested version`,
      );
    return { saved, version };
  });

  const page = await renderPage(saved, version);
  if (Buffer.byteLength(page) > MAX_BYTES) throw new Error("figure exceeds Orca's HTML size limit");
  const file = `aporia-${randomUUID()}.html`;
  await writeFile(join(scratch, file), page, { flag: "wx", mode: 0o600 });
  return `::orca-visual{file="${file}"}`;
}

async function renderPage(project: ProjectFile, version: FigureVersion): Promise<string> {
  await ensureRenderers();
  const shown = liveShown(project, version);
  const { meta, structured } = figureView({}, project, version, shown);
  const rendered = renderScene(meta.spec, {
    revealed: meta.state === "exploring" ? ["prediction", "answer"] : [],
    params: meta.set ?? {},
  });
  const engines = [...new Set(rendered.externals.map(({ type }) => type))];
  if (engines.length)
    throw new Error(
      `Orca inline cannot play this figure's external engines (${engines.join(", ")}). Open it in an MCP Apps host.`,
    );
  return interactiveOrcaPage({
    ...meta,
    title: structured.title,
    ...(structured.question ? { question: structured.question } : {}),
  });
}
