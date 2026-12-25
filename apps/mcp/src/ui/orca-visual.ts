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
import { cardSeen } from "./card-seen.js";
import { interactiveOrcaPage } from "./orca-page.js";

const MAX_BYTES = 512_000;
const USAGE = "usage: aporia --orca-visual PROJECT FIGURE [VERSION] [--copy]";

/** Printed instead of a directive when the host already drew the card. */
const alreadyDrawn = (figure: number): string =>
  `No copy published: the host already drew the Aporia card for Fig. ${String(figure)}. Add no ::orca-visual directive. ` +
  `If this chat has no card for it, call aporia_show with figure=${String(figure)}; if the person cannot see the card or ` +
  "asks for a copy, run this command again with --copy.";

function figureNumber(value: string | undefined): number {
  const number = Number(value);
  if (!/^[1-9]\d*$/.test(value ?? "") || !Number.isSafeInteger(number)) throw new Error(USAGE);
  return number;
}

/** The directive that shows a saved figure in an Orca chat, or why none is needed. */
export async function orcaVisual(
  store: ProjectStore,
  { home, scratch }: { readonly home: string; readonly scratch: string | undefined },
  args: readonly string[],
): Promise<string> {
  const positional = args.filter((arg) => arg !== "--copy");
  const [project, figureArg, versionArg] = positional;
  if (!project || positional.length > 3) throw new Error(USAGE);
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
  if (!args.includes("--copy") && cardSeen(home, saved.slug, figure)) return alreadyDrawn(figure);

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
