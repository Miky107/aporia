import { lazy, Suspense } from "react";
import type { ReactNode } from "react";

import { AuthRouter } from "../features/auth";

// Split points: a signed-out visitor downloads the auth pages and the landing page, never the signed-in app, and a
// signed-in learner never downloads the landing page.
const LandingPage = lazy(() =>
  import("../features/landing/LandingPage").then((module) => ({ default: module.LandingPage })),
);
const AppRoutes = lazy(() =>
  import("./AppRoutes").then((module) => ({ default: module.AppRoutes })),
);

/**
 * Auth pages and the gate sit outside the providers: no session stream opens until the learner is signed in.
 * Signed-out visitors at `/` see the landing page; every other protected path shows the sign-in form.
 */
export function App(): ReactNode {
  return (
    <AuthRouter
      landing={
        <Suspense fallback={null}>
          <LandingPage />
        </Suspense>
      }
    >
      <Suspense fallback={null}>
        <AppRoutes />
      </Suspense>
    </AuthRouter>
  );
}
