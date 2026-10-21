import type { MessageKey } from "../../i18n/en";
import type { Support } from "../curriculum/pathModel";
import type { MapState } from "../thread/threadMap";

/** Legend order, from least to most understood. */
export const MAP_STATES: readonly MapState[] = ["seen", "practiced", "explained", "review"];

export const STATE_LABEL: Readonly<Record<MapState, MessageKey>> = {
  seen: "map.state.seen",
  practiced: "map.state.practiced",
  explained: "map.state.explained",
  review: "map.state.review",
};

/** How a worked idea of the plan was reached, in words: with help along the way, or alone on a challenge. */
export const SUPPORT_LABEL: Readonly<Record<Support, MessageKey>> = {
  help: "map.support.help",
  own: "map.support.own",
};

/** Legend order for the support words: with help first, then on one's own. */
export const SUPPORTS: readonly Support[] = ["help", "own"];
