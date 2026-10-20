// Spanish is the alternative product language; it mirrors en.ts key for key.
import type { MessageKey } from "./en";

export const es: Record<MessageKey, string> = {
  "app.name": "Aporia",

  "first.placeholder": "¿Qué quieres entender de verdad?",
  "first.examples.label": "Ejemplos que puedes decir o escribir",
  "first.examples.0": "integrales",
  "first.examples.1": "cómo funciona la atención en un transformer",
  "first.examples.2": "por qué cayó Roma",

  "composer.label": "Mensaje para el tutor",
  "composer.placeholder": "Escribe o habla…",
  "composer.followUpPlaceholder": "Pregunta desde la Fig. {n}…",
  "composer.mic": "Dictar (disponible próximamente)",
  "composer.send": "Enviar",

  "chat.label": "Conversación",
  "chat.speaker.tutor": "Tutor",
  "chat.speaker.you": "Tú",
  "chat.empty": "Empieza escribiendo lo que quieres entender.",

  "moment.reference": "Fig. {n} · {title}",
  "moment.openLabel": "Ver Fig. {n}: {title}",

  "panel.label": "Panel de momentos",
  "panel.empty": "La figura aparecerá cuando el tutor la abra.",
  "panel.announce": "Nueva figura: Fig. {n}, {title}",
  "panel.strip.label": "Momentos de la conversación",
  "panel.strip.item": "Fig. {n} · {title}",
  "panel.current": "Ahora",

  "focus.current": "Estás en Fig. {n}",
  "focus.return": "Volver al presente",
  "focus.hint": "Aporia recuerda lo de entonces y lo que vino después.",

  "status.connecting": "Conectando con el tutor…",
  "status.reconnecting": "Reconectando…",
  "status.failed": "Se perdió la conexión con el tutor. Revisa la red y vuelve a intentarlo.",
  "error.submit": "No se pudo enviar tu mensaje. Inténtalo de nuevo.",

  "scene.degraded.primitive": "Una parte de la figura se muestra de forma simplificada.",
  "scene.degraded.table": "No pude dibujar la figura; te muestro una tabla de valores.",
  "scene.degraded.text": "No pude dibujar la figura; te la describo con texto.",
  "moment.pin": "Fijar Fig. {n}",
  "moment.pinned": "Fig. {n} fijada",
};
