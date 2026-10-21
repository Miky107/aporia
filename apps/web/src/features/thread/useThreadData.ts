import { useShallow } from "zustand/react/shallow";

import { threadDataOf, useThreadStore } from "./threadStore";
import type { ThreadData } from "./threadTypes";

/** The thread's content without its actions; shallow-compared so action-only changes do not re-render. */
export function useThreadData(): ThreadData {
  return useThreadStore(useShallow(threadDataOf));
}
