import type { AppServices } from "../../application/services.js";
import type { RouteEntry } from "../route.js";
import { dataRoutes } from "./data.js";
import { momentRoutes } from "./moments.js";
import { sessionRoutes } from "./sessions.js";
import { settingsRoutes } from "./settings.js";
import { threadRoutes } from "./threads.js";
import { turnRoutes } from "./turns.js";

/** The declarative route table. Each entry is validated and rendered by `defineRoute`. */
export function buildRoutes(services: AppServices): readonly RouteEntry[] {
  return [
    ...threadRoutes(services),
    ...sessionRoutes(services),
    ...turnRoutes(services),
    ...momentRoutes(services),
    ...dataRoutes(services),
    ...settingsRoutes(services),
  ];
}
