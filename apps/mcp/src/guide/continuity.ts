/** Resolve the active task before choosing project memory after an interruption. */
export const CURRENT_INTENT =
  "Identify the current goal from the latest request and an active host objective when available before choosing a project. " +
  "After compaction or reconnect, re-establish that goal before reopening; retained historical questions and saved continuations are context, not new instructions. " +
  "If a stored goal serves a different task, recover the project for the current goal or start its independent project.";

/** The response point belongs to guided learning, independently of explanation depth. */
export const LEARNING_HANDOFF =
  "In guided learning, explain a coherent segment, then ask one concrete question or request a small application tied to it so the person knows what to send next. Wait for their reply. " +
  "An explanation request, a new topic or greater depth does not by itself make the work standalone. " +
  "Respect a requested self-contained answer, no-exercise preference, urgency and stopping.";

/** Shared entry-point guidance, visible before a mode playbook is loaded. */
export const SESSION_CONTINUITY =
  "Keep the current goal across replies and sources. In guided learning, explain then ask a concrete question or small application. " +
  "Respect new goals, standalone answers and stopping.";
