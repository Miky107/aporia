// The "Models" settings section: bring-your-own-key connections (ADR-012) and OAuth sign-in connections.
// English defines the keys; Spanish mirrors them key for key. Provider names come from the registry
// (contracts/providers.yaml labels), not from here; models.tos.* holds the terms notes the registry's tosNote names.
export const modelsEn = {
  "models.title": "Models",
  "models.lead":
    "Use your own provider keys. Your sessions then run on your account with that provider. Each key is stored encrypted and never shown again.",
  "models.loading": "Loading your connections…",
  "models.loadFailed": "Your connections could not be loaded.",
  "models.empty": "No keys yet. Aporia uses its own models until you add one.",
  "models.noFallback":
    "If a key fails, Aporia tries your other connected providers. It never switches your sessions to its own models without asking.",
  "models.spendingHint":
    "Tip: set a spending limit for this key at the provider, so a busy month cannot surprise you.",

  "models.tos.no_consumer_login":
    "Connect with an API key. This provider's terms do not allow signing in here with a consumer chat subscription.",

  "models.connection.api_key": "Key ending in {last4}",
  "models.connection.oauth_pkce": "Connected with {provider} · key ending in {last4}",
  "models.connection.none": "No key needed",
  "models.endpoint": "Endpoint: {url}",
  "models.voiceOnly": "Used for voice only.",
  "models.checkedAt": "Checked {date}",

  "models.status.untested": "Not tested yet",
  "models.status.ok": "Working",
  "models.status.auth_error": "Key rejected",
  "models.status.model_not_found": "Model not found",
  "models.status.quota": "Out of credit or quota",
  "models.status.network": "Provider unreachable",
  "models.status.error": "The provider failed",

  "models.test": "Test connection",
  "models.testing": "Testing…",
  "models.testResult": "{status} · tested with {model}",
  "models.testLimited": "Too many tests. Try again in {seconds} s.",
  "models.testFailed": "The test could not run. Try again in a moment.",

  "models.delete": "Delete key",
  "models.deleteTitle": "Delete the {provider} key?",
  "models.deleteBody": "Sessions stop using this key right away. You can add it again later.",
  "models.deleteConfirm": "Delete",
  "models.cancel": "Cancel",
  "models.deleteFailed": "The key was not deleted. Try again.",

  "models.tiers.title": "Model per tier",
  "models.tiers.lead":
    "Aporia picks a tier for each task: economy for quick checks, advanced for the hardest steps.",
  "models.tiers.freeTextLead":
    "Name the model ids this endpoint serves. A tier left empty is not used.",
  "models.tier.economy": "Economy",
  "models.tier.intermediate": "Intermediate",
  "models.tier.advanced": "Advanced",
  "models.tier.default": "Default ({model})",
  "models.tier.none": "Not used",
  "models.tier.placeholder": "Model id, for example {example}",
  "models.tiers.save": "Save models",
  "models.tiers.saving": "Saving…",
  "models.tiers.saved": "Models saved.",
  "models.tiers.saveFailed": "These models were not saved. Check the model ids.",
  "models.tiers.needsModel": "Name at least one model so sessions can use this connection.",

  "models.add.title": "Add a key",
  "models.add.provider": "Provider",
  "models.add.apiKey": "API key",
  "models.add.apiKeyHint":
    "Stored encrypted. Only its last four characters are shown after saving.",
  "models.add.baseUrl": "Endpoint URL (https)",
  "models.add.baseUrlHint":
    "The OpenAI-compatible base URL, for example https://llm.example.com/v1.",
  "models.add.presetHint": "Leave empty to use {url}.",
  "models.add.submit": "Save key",
  "models.add.saving": "Saving…",
  "models.add.saved": "Key saved. Test it to check it works.",
  "models.add.failed": "The key was not saved. Check it and try again.",
  "models.add.refused":
    "Not saved. Check the key, and use a public https address for the endpoint.",

  "models.oauth.lead":
    "One click: {provider} issues a key for Aporia, billed to your own {provider} account.",
  "models.oauth.connect": "Connect with {provider}",
  "models.oauth.connecting": "Opening {provider}…",
  "models.oauth.finishing": "Finishing the {provider} connection…",
  "models.oauth.finishingAny": "Finishing the connection…",
  "models.oauth.connected": "{provider} is connected. Choose a model per tier in its entry.",
  "models.oauth.expired": "That authorization expired or was not started here. Connect again.",
  "models.oauth.failed": "The provider could not be connected. Try again.",
  "models.oauth.spendingHint": "At {provider}, set a credit limit for the key it creates.",
};

export const modelsEs: Record<keyof typeof modelsEn, string> = {
  "models.title": "Modelos",
  "models.lead":
    "Usa tus propias claves de proveedor. Tus sesiones correrán en tu cuenta con ese proveedor. Cada clave se guarda cifrada y no vuelve a mostrarse.",
  "models.loading": "Cargando tus conexiones…",
  "models.loadFailed": "No se pudieron cargar tus conexiones.",
  "models.empty": "Aún no hay claves. Aporia usa sus propios modelos hasta que añadas una.",
  "models.noFallback":
    "Si una clave falla, Aporia prueba tus otros proveedores conectados. Nunca pasa tus sesiones a sus propios modelos sin preguntarte.",
  "models.spendingHint":
    "Consejo: pon un límite de gasto a esta clave en el proveedor, para que un mes intenso no te sorprenda.",

  "models.tos.no_consumer_login":
    "Conéctalo con una clave de API. Los términos de este proveedor no permiten iniciar sesión aquí con una suscripción de chat de consumo.",

  "models.connection.api_key": "Clave terminada en {last4}",
  "models.connection.oauth_pkce": "Conectado con {provider} · clave terminada en {last4}",
  "models.connection.none": "No necesita clave",
  "models.endpoint": "Endpoint: {url}",
  "models.voiceOnly": "Solo se usa para voz.",
  "models.checkedAt": "Comprobada el {date}",

  "models.status.untested": "Sin probar",
  "models.status.ok": "Funciona",
  "models.status.auth_error": "Clave rechazada",
  "models.status.model_not_found": "Modelo no encontrado",
  "models.status.quota": "Sin crédito o cuota",
  "models.status.network": "Proveedor inalcanzable",
  "models.status.error": "El proveedor falló",

  "models.test": "Probar conexión",
  "models.testing": "Probando…",
  "models.testResult": "{status} · probada con {model}",
  "models.testLimited": "Demasiadas pruebas. Inténtalo de nuevo en {seconds} s.",
  "models.testFailed": "No se pudo hacer la prueba. Inténtalo en un momento.",

  "models.delete": "Eliminar clave",
  "models.deleteTitle": "¿Eliminar la clave de {provider}?",
  "models.deleteBody":
    "Las sesiones dejan de usar esta clave enseguida. Puedes volver a añadirla más tarde.",
  "models.deleteConfirm": "Eliminar",
  "models.cancel": "Cancelar",
  "models.deleteFailed": "La clave no se eliminó. Inténtalo de nuevo.",

  "models.tiers.title": "Modelo por nivel",
  "models.tiers.lead":
    "Aporia elige un nivel para cada tarea: económico para comprobaciones rápidas, avanzado para los pasos más difíciles.",
  "models.tiers.freeTextLead":
    "Escribe los ids de modelo que sirve este endpoint. Un nivel vacío no se usa.",
  "models.tier.economy": "Económico",
  "models.tier.intermediate": "Intermedio",
  "models.tier.advanced": "Avanzado",
  "models.tier.default": "Predeterminado ({model})",
  "models.tier.none": "Sin usar",
  "models.tier.placeholder": "Id del modelo, por ejemplo {example}",
  "models.tiers.save": "Guardar modelos",
  "models.tiers.saving": "Guardando…",
  "models.tiers.saved": "Modelos guardados.",
  "models.tiers.saveFailed": "No se guardaron estos modelos. Revisa los ids.",
  "models.tiers.needsModel":
    "Escribe al menos un modelo para que las sesiones puedan usar esta conexión.",

  "models.add.title": "Añadir una clave",
  "models.add.provider": "Proveedor",
  "models.add.apiKey": "Clave de API",
  "models.add.apiKeyHint":
    "Se guarda cifrada. Después solo se muestran sus cuatro últimos caracteres.",
  "models.add.baseUrl": "URL del endpoint (https)",
  "models.add.baseUrlHint":
    "La URL base compatible con OpenAI, por ejemplo https://llm.example.com/v1.",
  "models.add.presetHint": "Déjalo vacío para usar {url}.",
  "models.add.submit": "Guardar clave",
  "models.add.saving": "Guardando…",
  "models.add.saved": "Clave guardada. Pruébala para comprobar que funciona.",
  "models.add.failed": "La clave no se guardó. Revísala e inténtalo de nuevo.",
  "models.add.refused":
    "No se guardó. Revisa la clave y usa una dirección https pública para el endpoint.",

  "models.oauth.lead":
    "Con un clic: {provider} emite una clave para Aporia, que se cobra de tu propia cuenta de {provider}.",
  "models.oauth.connect": "Conectar con {provider}",
  "models.oauth.connecting": "Abriendo {provider}…",
  "models.oauth.finishing": "Terminando la conexión con {provider}…",
  "models.oauth.finishingAny": "Terminando la conexión…",
  "models.oauth.connected": "{provider} está conectado. Elige un modelo por nivel en su entrada.",
  "models.oauth.expired": "Esa autorización caducó o no se inició aquí. Vuelve a conectar.",
  "models.oauth.failed": "No se pudo conectar el proveedor. Inténtalo de nuevo.",
  "models.oauth.spendingHint": "En {provider}, pon un límite de crédito a la clave que crea.",
};
