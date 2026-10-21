import { lazy, Suspense } from "react";
import type { ComponentType, LazyExoticComponent, ReactNode } from "react";

import { normalizePath } from "../features/auth/AuthRouter";
import { AppProviders } from "./AppProviders";
import { AppShell } from "./AppShell";
import { APP_ROUTES } from "./routes";

/** Each page is its own chunk, fetched on the full page load that reaches it. */
function lazyPage<K extends string>(
  load: () => Promise<Record<K, ComponentType>>,
  name: K,
): LazyExoticComponent<ComponentType> {
  return lazy(() => load().then((module) => ({ default: module[name] })));
}

const AccountPage = lazyPage(() => import("../features/account/AccountPage"), "AccountPage");
const LibraryPage = lazyPage(() => import("../features/materials/LibraryPage"), "LibraryPage");
const NotebookPage = lazyPage(() => import("../features/notebook/NotebookPage"), "NotebookPage");
const PathPage = lazyPage(() => import("../features/curriculum/PathPage"), "PathPage");
const ReviewPage = lazyPage(() => import("../features/review/ReviewPage"), "ReviewPage");

const PAGES: Readonly<Record<string, LazyExoticComponent<ComponentType>>> = {
  [APP_ROUTES.library]: LibraryPage,
  [APP_ROUTES.review]: ReviewPage,
  [APP_ROUTES.account]: AccountPage,
  [APP_ROUTES.settings]: AccountPage,
  [APP_ROUTES.notebook]: NotebookPage,
  [APP_ROUTES.path]: PathPage,
};

export interface AppRoutesProps {
  /** Defaults to the address bar; pages navigate with full loads. */
  readonly pathname?: string;
}

/** Signed-in pages. The pages open no session stream; every other path is the conversation. */
export function AppRoutes({ pathname = window.location.pathname }: AppRoutesProps): ReactNode {
  const Page = PAGES[normalizePath(pathname)];
  if (Page !== undefined) {
    return (
      <Suspense fallback={null}>
        <Page />
      </Suspense>
    );
  }
  return (
    <AppProviders>
      <AppShell />
    </AppProviders>
  );
}
