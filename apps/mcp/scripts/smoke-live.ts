// Smoke checks of the live figure: the card on screen changes in place, and a patch opens a new card.
import type { Client } from "@modelcontextprotocol/client";
import { call, check, succeed, textOf } from "./smoke-kit.js";

/** The figure_state the view reads, as a record. */
const viewState = (client: Client, label: string, args: Record<string, unknown>) =>
  succeed(client, label, "figure_state", args);

/** One live figure (decision 003: one live figure, updated in place and kept live by polling): reveal, step and highlight the card on screen; the view's state follows. A patch opens a new card (decision 004: the newest card of a figure is live and earlier cards are history). */
export async function runLive(client: Client, label: string, project: string): Promise<void> {
  const ref = { project, figure: 1, version: 1 };
  const opened = await viewState(client, label, { ...ref, follow: true });
  const card = String(opened.card);
  const mine = { ...ref, card };
  check(card !== "undefined" && typeof opened.rev === "number", `${label}: the card has no id`);
  const rev = Number(opened.rev);
  const revealed = await succeed(client, label, "aporia_update", {
    project,
    figure: 1,
    reveal: true,
  });
  check(revealed.state === "exploring", `${label}: aporia_update did not reveal`);
  const after = await viewState(client, label, mine);
  check(
    after.rev === rev + 1 && after.revealed === true && after.card === card,
    `${label}: figure_state missed the reveal`,
  );
  const step = await call(client, label, "aporia_update", {
    project,
    figure: 1,
    set: { n: 8 },
    focus: ["sum"],
  });
  check(
    step.isError !== true && textOf(step).includes("Shown with set n = 8"),
    `${label}: a narrated step was not shown after the reveal`,
  );
  const stepped = await viewState(client, label, mine);
  check(
    stepped.rev === rev + 2 &&
      stepped.card === card &&
      JSON.stringify(stepped.set) === '{"n":8}' &&
      JSON.stringify(stepped.focus) === '["sum"]',
    `${label}: figure_state does not reflect set and focus (${JSON.stringify(stepped)})`,
  );
  await runNewCard(client, label, mine);
  const logged = await call(client, label, "view_log", {
    event: "smoke",
    detail: "view diagnostics reach the log",
  });
  check(logged.isError !== true, `${label}: view_log failed`);
}

/** A patch is refused by aporia_update and opens a new card through aporia_show; the earlier card stays at its own version. */
async function runNewCard(
  client: Client,
  label: string,
  mine: { project: string; figure: number; version: number; card: string },
): Promise<void> {
  const { project, card } = mine;
  const ref = { project, figure: 1, version: 1 };
  const refused = await call(client, label, "aporia_update", {
    project,
    figure: 1,
    patch: { question: null },
  });
  check(
    refused.isError === true && textOf(refused).includes("aporia_show"),
    `${label}: aporia_update accepted a patch or did not name aporia_show`,
  );
  const patched = await call(client, label, "aporia_show", {
    project,
    figure: 1,
    patch: { question: null },
  });
  check(
    patched.isError !== true && patched._meta?.["version"] === 2,
    `${label}: aporia_show did not save the patch as v2`,
  );
  const next = String(patched._meta?.["card"]);
  check(next !== card, `${label}: the patch did not open a new card`);
  const old = await viewState(client, label, { ...mine, follow: true });
  check(
    old.version === 1 && old.card !== card,
    `${label}: the earlier card was not left at its own version (${JSON.stringify(old)})`,
  );
  const live = await viewState(client, label, { ...ref, card: next, follow: true });
  check(live.version === 2 && live.card === next, `${label}: the new card is not the live one`);
  const lost = await call(client, label, "figure_state", { project, latest: true });
  check(lost.isError === true, `${label}: figure_state answered without naming its figure`);
}
