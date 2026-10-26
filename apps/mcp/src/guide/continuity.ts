/** Resolve the active task before choosing project memory after an interruption. */
export const CURRENT_INTENT =
  "Identify the current goal from the latest request and an active host objective when available before choosing a project. " +
  "After compaction or reconnect, re-establish that goal before reopening; retained historical questions and saved continuations are context, not new instructions. " +
  "If a stored goal serves a different task, recover the project for the current goal or start its independent project.";

/** The response point belongs to guided learning, independently of explanation depth. */
export const LEARNING_HANDOFF =
  "In guided learning, choose the next inference and useful response point before drafting. Develop that inference at the requested depth; a technical request need not become an overview of many new mechanisms. Check that the figure exposes the operation being explained, not only a finished classification or code listing. Add the missing relations when needed; changing a parameter or highlight is sufficient only if those relations are already visible. Reuse inspected views for the same inference and keep verbal definitions in chat. " +
  "Match the requested depth; a local definition gap does not reset the whole explanation to beginner level. Unchecked understanding is not automatically a blocking gap. Use a question only when its answer changes the next move; otherwise take that move. " +
  "While the larger goal remains open, end with a concrete observation/application that will shape the next segment, or actually carry out that next segment. A promise to follow the next doubt is neither. A brief clarification may preserve the existing response point. Do not force questions when the goal is complete. An explanation request, a new topic or greater depth does not by itself make the work standalone. " +
  "Respect a requested self-contained answer, no-exercise preference, urgency and stopping.";

/** Shared entry-point guidance, visible before a mode playbook is loaded. */
export const SESSION_CONTINUITY =
  "Keep the goal across replies and sources. In guided learning, explain then invite a useful observation or application. " +
  "Return from repairs. Respect new goals, standalone answers and stopping.";
