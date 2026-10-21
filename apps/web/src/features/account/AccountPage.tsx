import type { ReactNode } from "react";

import { PageFrame } from "../../app/PageFrame";
import { t } from "../../i18n/t";
import { useAuth } from "../auth/useAuth";
import { isDesktopRuntime } from "../session/api/apiRuntime";
import { ModelsSection } from "../models/ModelsSection";
import { ConsentsSection } from "../privacy/ConsentsSection";
import { ErasureSection } from "../privacy/ErasureSection";
import { ExportSection } from "../privacy/ExportSection";
import "../privacy/settings.css";
import "./account-menu.css";
import "./account-page.css";
import {
  AppearanceSection,
  DevicesSection,
  PasswordSection,
  ProfileSection,
  SignOutSection,
} from "./AccountSections";

/**
 * /account (and /settings): the person, how they sign in, how Aporia looks, and their data. Calm sections in the
 * order people look for them; the irreversible one comes last.
 */
export function AccountPage(): ReactNode {
  return isDesktopRuntime() ? <LocalSettingsPage /> : <HostedAccountPage />;
}

/** Desktop (ADR-046): no account, password, devices or sign-out; the rest stays. */
function LocalSettingsPage(): ReactNode {
  return (
    <PageFrame title={t("desktop.settings.title")} lead={t("desktop.settings.lead")}>
      <AppearanceSection />
      <ModelsSection />
      <ExportSection />
      <ConsentsSection />
      <ErasureSection />
    </PageFrame>
  );
}

function HostedAccountPage(): ReactNode {
  const { user } = useAuth();
  return (
    <PageFrame title={t("account.title")} lead={t("account.lead")}>
      {user === null ? null : <ProfileSection user={user} />}
      {user === null ? null : <PasswordSection user={user} />}
      <AppearanceSection />
      <DevicesSection />
      <ModelsSection />
      <ExportSection />
      <ConsentsSection />
      <SignOutSection />
      <ErasureSection />
    </PageFrame>
  );
}
