// The desktop shell (ADR-046): one local learner, no accounts. Start-up states and the settings entry point that
// replaces the account menu. English defines the keys; Spanish mirrors them key for key.
export const desktopEn = {
  "desktop.starting": "Starting Aporia…",
  "desktop.failed": "Aporia could not start its local service. Close the app and open it again.",
  "desktop.settings.title": "Settings",
  "desktop.settings.lead": "How Aporia looks, the models it uses, and your data on this computer.",
  "desktop.menu.toggle": "Settings menu",
  "desktop.menu.settings": "Settings",
  "desktop.unauthorized":
    "The local service did not accept this request. Close Aporia and open it again.",
};

export const desktopEs: Record<keyof typeof desktopEn, string> = {
  "desktop.starting": "Iniciando Aporia…",
  "desktop.failed":
    "Aporia no pudo iniciar su servicio local. Cierra la aplicación y vuelve a abrirla.",
  "desktop.settings.title": "Ajustes",
  "desktop.settings.lead": "Cómo se ve Aporia, los modelos que usa y tus datos en este equipo.",
  "desktop.menu.toggle": "Menú de ajustes",
  "desktop.menu.settings": "Ajustes",
  "desktop.unauthorized":
    "El servicio local no aceptó esta solicitud. Cierra Aporia y vuelve a abrirla.",
};
