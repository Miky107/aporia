import { GUARDRAILS } from "@aporia/core/generated";
import { resolveLang, type Lang } from "../domain/lang.js";

export type ResourceTable = Readonly<Record<string, readonly string[]>>;

/**
 * The generic line every region gets. It is lang-keyed because the policy's own default line is English only;
 * for English it reads the same as `GUARDRAILS.safety.crisisResources.default`.
 */
const GENERIC_RESOURCE: Readonly<Record<Lang, string>> = {
  en: "talk to someone you trust or contact your local emergency services",
  es: "habla con alguien de confianza o contacta a los servicios de emergencia de tu zona",
};

const CRISIS: Readonly<Record<Lang, (resources: string) => string>> = {
  en: (resources) => `Thank you for telling me. Please reach out now to a trusted adult and to crisis services. Resources: ${resources}. We are stopping the lesson here.`,
  es: (resources) => `Gracias por contármelo. Busca ahora a un adulto de confianza y a los servicios de crisis. Recursos: ${resources}. Paramos la lección aquí.`,
};

const REDIRECT: Readonly<Record<Lang, string>> = {
  en: "Let's keep to the lesson. What part of the problem would you like to look at next?",
  es: "Sigamos con la lección. ¿Qué parte del problema quieres mirar ahora?",
};

/** Home region per language, used only when the deployment did not pin one. English has none: it spans many countries. */
const HOME_REGION: Readonly<Partial<Record<Lang, string>>> = { es: "ES" };

/** An explicit region wins; otherwise the language's home region; otherwise the generic line only. */
export const regionFor = (lang: string, region?: string): string => region ?? HOME_REGION[resolveLang(lang)] ?? "default";

/** The region's own numbers first, then the generic line. Unknown regions and "default" get the generic line only. */
export function crisisResources(lang: string, region?: string, table: ResourceTable = GUARDRAILS.safety.crisisResources): readonly string[] {
  const resolved = regionFor(lang, region);
  const specific = resolved === "default" ? [] : (table[resolved] ?? []);
  return [...new Set([...specific, GENERIC_RESOURCE[resolveLang(lang)]])];
}

/** Deterministic crisis text: names a trusted adult and crisis services, then the resources. Never generated. */
export function crisisText(lang: string, region?: string, resources: ResourceTable = GUARDRAILS.safety.crisisResources): string {
  return CRISIS[resolveLang(lang)](crisisResources(lang, region, resources).join("; "));
}

/** Short deterministic line returning the learner to the lesson after a harmful request. */
export const redirectText = (lang: string): string => REDIRECT[resolveLang(lang)];
