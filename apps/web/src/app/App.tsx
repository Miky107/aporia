import type { ReactNode } from "react";

import { AppProviders } from "./AppProviders";
import { AppShell } from "./AppShell";

export function App(): ReactNode {
  return (
    <AppProviders>
      <AppShell />
    </AppProviders>
  );
}
