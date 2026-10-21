import type { AppServices } from "../../application/services.js";
import type { RouteEntry } from "../route.js";
import { agentRoutes } from "./agents.js";
import { challengeRoutes } from "./challenges.js";
import { conceptRoutes } from "./concepts.js";
import { consentRoutes } from "./consents.js";
import { curriculumRoutes } from "./curriculum.js";
import { erasureRoutes } from "./erasure.js";
import { exportRoutes } from "./exports.js";
import { jobRoutes } from "./jobs.js";
import { materialRoutes } from "./materials.js";
import { momentRoutes } from "./moments.js";
import { reviewRoutes } from "./review.js";
import { sandboxRoutes } from "./sandboxes.js";
import { sessionRoutes } from "./sessions.js";
import { settingsRoutes } from "./settings.js";
import { speechRoutes } from "./speech.js";
import { threadRoutes } from "./threads.js";
import { turnRoutes } from "./turns.js";

/** The declarative route table. Each entry is validated and rendered by `defineRoute`. */
export function buildRoutes(services: AppServices): readonly RouteEntry[] {
  return [
    ...threadRoutes(services),
    ...sessionRoutes(services),
    ...turnRoutes(services),
    ...momentRoutes(services),
    ...erasureRoutes(services),
    ...exportRoutes(services),
    ...consentRoutes(services),
    ...settingsRoutes(services),
    ...speechRoutes(services),
    ...jobRoutes(services),
    ...curriculumRoutes(services),
    ...reviewRoutes(services),
    ...challengeRoutes(services),
    ...sandboxRoutes(services),
    ...materialRoutes(services),
    ...conceptRoutes(services),
    ...agentRoutes(services),
  ];
}
