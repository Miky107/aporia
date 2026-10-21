// English is the primary product language and the default locale (ADR-029 §1).
// Its keys define MessageKey; es.ts must mirror them key for key.
import { shellEn } from "./catalogs/shell";
import { materialsEn } from "./catalogs/materials";
import { curriculumEn } from "./catalogs/curriculum";
import { notebookEn } from "./catalogs/notebook";
import { reviewEn } from "./catalogs/review";
import { privacyEn } from "./catalogs/privacy";
import { authEn } from "./catalogs/auth";
import { landingEn } from "./catalogs/landing";
import { accountEn } from "./catalogs/account";
import { figureEn } from "./catalogs/figure";
import { modelsEn } from "./catalogs/models";
import { desktopEn } from "./catalogs/desktop";
import { providerPickerEn } from "./catalogs/providerPicker";

export const en = {
  "app.name": "Aporia",

  "top.brand": "aporia",
  "top.untitled": "New conversation",
  "top.sessions": "Sessions and tokens",
  "top.signOut": "Sign out",
  "top.map": "Map",

  "map.heading": "Comprehension map",
  "map.subtitle": "What you can already explain and what is still missing.",
  "map.hide": "Hide map",
  "map.empty": "Figures will appear here as you go.",
  "map.list": "Figures by idea",
  "map.state.seen": "seen",
  "map.state.practiced": "practiced",
  "map.state.explained": "you can explain it",
  "map.state.review": "review",
  "map.support.help": "understood with help",
  "map.support.own": "solved on your own",
  "map.expand": "Show details for {title}",
  "map.goTo": "Go to the scene",
  "map.legend": "States",
  "map.legendToggle": "What the marks mean",
  "map.quote": "You explained it as: «{text}»",
  "map.notYet": "You have not explained it in your own words yet.",

  "scene.ask": "Ask from here",
  "scene.askFrom": "Ask from here about Fig. {n}",
  "scene.pin": "Pin",
  "scene.pinned": "Pinned",
  "scene.pinNamed": "Pin Fig. {n}",
  "scene.fig": "Fig. {n}",
  "scene.from": "From Fig. {n} · {title}",
  "scene.history": "Steps of the figure",
  "scene.state": "Step {i} of {total}",
  "scene.earlier": "Earlier step",
  "scene.question": "Question",
  "scene.drawing": "drawing the figure…",
  "scene.notes": "Side notes ({n})",
  "scene.degraded.primitive": "Part of the figure is shown in a simplified form.",
  "scene.degraded.table": "figure unavailable · showing a table of values",
  "scene.degraded.text": "figure unavailable · showing a text description",

  "figure.unavailable": "figure unavailable · {reason}",
  "figure.reason.degraded": "the explanation continues below",
  "figure.reason.invalid": "it could not be drawn",
  "figure.reason.tutor": "the tutor did not finish it",
  "figure.reason.timeout": "it took too long",

  "reply.label": "Your answer",
  "reply.message": "You",
  "thinking.label": "Aporia is thinking…",
  "note.safety": "Adjusted for safety.",
  "note.reviewed": "Reviewed.",
  "note.fallback": "Fallback answer.",
  "notice.unanswered": "The tutor could not answer this turn. Send your message again.",
  "memory.label": "From an earlier conversation: {text}",

  "composer.label": "Message for the tutor",
  "composer.placeholder": "Ask whatever you want…",
  "composer.answerPlaceholder": "Answer in your own words…",
  "composer.askPlaceholder": "Ask about Fig. {n}…",
  "composer.send": "Send",
  "composer.banner": "Asking from Fig. {n}",
  "composer.bannerCancel": "Cancel asking from here",

  "first.lead": "What do you really want to understand?",
  "first.examples.label": "Examples you can say or type",
  "first.examples.0": "integrals",
  "first.examples.1": "how attention works in a transformer",
  "first.examples.2": "why the Roman Republic fell",

  "status.connecting": "Connecting to the tutor…",
  "status.reconnecting": "Reconnecting…",
  "status.failed": "Lost the connection to the tutor. Check your network and try again.",
  "error.submit": "Your message could not be sent. Please try again.",

  "threads.label": "Threads",
  "threads.toggle": "{title}, switch thread",
  "threads.new": "New thread",
  "threads.untitled": "Untitled thread",
  "threads.updated": "Updated {date}",
  "threads.archive": "Archive",
  "threads.archiveNamed": "Archive {title}",
  "threads.empty": "No threads yet.",
  "threads.error": "Something went wrong with your threads. Try again.",
  "threads.mode.learn": "Learn",
  "threads.mode.practice": "Practice",
  "threads.mode.studio": "Studio",
  "threads.mode.research": "Research",
  "threads.mode.debug": "Debug",
  "threads.stance.now.learn": "Learning",
  "threads.stance.now.practice": "Practicing",
  "threads.stance.now.studio": "Creating",
  "threads.stance.now.research": "Researching",
  "threads.stance.now.debug": "Debugging",
  "threads.stance.desc.learn": "Aporia asks you to predict before it explains.",
  "threads.stance.desc.practice": "You try on your own; help comes when you ask.",
  "threads.stance.desc.studio":
    "You are making something; Aporia keeps your intent and checks constraints.",
  "threads.stance.desc.research":
    "Keeps what is observed, what is supposed and what follows apart.",
  "threads.stance.desc.debug": "Symptoms, hypotheses, and the cheapest check first.",
  "threads.stance.change": "change",
  "threads.stance.chosen": "you chose",
  "threads.stance.toggle": "{stance}. Change how Aporia accompanies this thread",
  "threads.stance.toggleChosen":
    "{stance}, you chose it. Change how Aporia accompanies this thread",
  "threads.stance.menu": "How Aporia accompanies this thread",
  "threads.stance.auto": "Let Aporia decide",
  "threads.stance.desc.auto": "Aporia reads it from your goal and your messages.",
  "threads.stance.failed": "It could not be changed. Try again.",

  "voice.start": "Talk",
  "voice.stop": "Stop voice",
  "voice.phase.idle": "Voice is off",
  "voice.phase.listening": "Listening",
  "voice.phase.hearing": "Hearing you",
  "voice.phase.transcribing": "Transcribing",
  "voice.phase.awaitingTutor": "Thinking",
  "voice.phase.speaking": "Speaking",
  "voice.phase.failed": "Voice stopped",
  "voice.error.denied": "Microphone access was blocked. Allow it in your browser settings.",
  "voice.error.unsupported": "Voice is not supported in this browser.",
  "voice.error.unavailable": "Voice is unavailable right now.",
  "voice.error.timeout": "The voice service took too long.",
  "voice.error.rejected": "The voice service could not process that audio.",
  "voice.error.limited": "Too many voice requests. Wait a moment.",
  ...shellEn,
  ...materialsEn,
  ...curriculumEn,
  ...notebookEn,
  ...reviewEn,
  ...privacyEn,
  ...authEn,
  ...landingEn,
  ...accountEn,
  ...figureEn,
  ...modelsEn,
  ...desktopEn,
  ...providerPickerEn,
} as const;

export type MessageKey = keyof typeof en;
