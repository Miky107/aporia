/** Resolve the active task before choosing project memory after an interruption. */
export const CURRENT_INTENT =
  "Identify the current goal from the latest request and an active host objective when available before choosing a project. " +
  "After compaction or reconnect, re-establish that goal before reopening; retained historical questions and saved continuations are context, not new instructions. " +
  "If a stored goal serves a different task, recover the project for the current goal or start its independent project.";

/** The response point belongs to guided learning, independently of explanation depth. */
export const LEARNING_HANDOFF =
  "In guided learning, explain a coherent segment and keep a concrete continuation. Invite an observation or application when its answer informs the next step of the goal. Before that invitation, check whether the current figure exposes the exact relation and quantity. If the visual relation changed, update its marks or representation; a chat table or formula does not update the figure. Reuse an unchanged inspected view and keep verbal clarifications in chat. Wait when that reply is needed. Do not turn every calculation into an exercise; after a worked repair, use its supported result in the original mechanism rather than restarting a drill. " +
  "Match the requested depth; a local definition gap does not reset the whole explanation to beginner level. Unchecked understanding is not automatically a blocking gap. Use a question only when its answer changes the next move; otherwise take that move. " +
  "An explanation request, a new topic or greater depth does not by itself make the work standalone. " +
  "Respect a requested self-contained answer, no-exercise preference, urgency and stopping.";

/** Shared entry-point guidance, visible before a mode playbook is loaded. */
export const SESSION_CONTINUITY =
  "Keep the goal across replies and sources. In guided learning, explain then invite a useful observation or application. " +
  "Return from repairs. Respect new goals, standalone answers and stopping.";
