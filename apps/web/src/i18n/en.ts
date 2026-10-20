// English is the primary product language and the default locale (ADR-029 §1).
// Its keys define MessageKey; es.ts must mirror them key for key.
export const en = {
  "app.name": "Aporia",

  "first.placeholder": "What do you really want to understand?",
  "first.examples.label": "Examples you can say or type",
  "first.examples.0": "integrals",
  "first.examples.1": "how attention works in a transformer",
  "first.examples.2": "why the Roman Republic fell",

  "composer.label": "Message for the tutor",
  "composer.placeholder": "Type or speak…",
  "composer.followUpPlaceholder": "Ask from Fig. {n}…",
  "composer.mic": "Dictate (coming soon)",
  "composer.send": "Send",

  "chat.label": "Conversation",
  "chat.speaker.tutor": "Tutor",
  "chat.speaker.you": "You",
  "chat.empty": "Start by typing what you want to understand.",

  "moment.reference": "Fig. {n} · {title}",
  "moment.openLabel": "View Fig. {n}: {title}",

  "panel.label": "Moments panel",
  "panel.empty": "The figure will appear when the tutor opens it.",
  "panel.announce": "New figure: Fig. {n}, {title}",
  "panel.strip.label": "Moments in this conversation",
  "panel.strip.item": "Fig. {n} · {title}",
  "panel.current": "Now",

  "focus.current": "You are at Fig. {n}",
  "focus.return": "Back to present",
  "focus.hint": "Aporia remembers what happened then and what came after.",

  "status.connecting": "Connecting to the tutor…",
  "status.reconnecting": "Reconnecting…",
  "status.failed": "Lost the connection to the tutor. Check your network and try again.",
  "error.submit": "Your message could not be sent. Please try again.",

  "scene.degraded.primitive": "Part of the figure is shown in a simplified form.",
  "scene.degraded.table": "The figure could not be drawn; here is a table of values.",
  "scene.degraded.text": "The figure could not be drawn; here is a text description.",
  "moment.pin": "Pin Fig. {n}",
  "moment.pinned": "Fig. {n} pinned",
} as const;

export type MessageKey = keyof typeof en;
