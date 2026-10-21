import { isDesktopRuntime } from "../api/apiRuntime";
import { openFetchStream } from "./openFetchStream";
import { parseSessionMessage, SESSION_EVENT_NAMES } from "./parseMessage";
import type { StreamOpener } from "./streamPort";

/**
 * Real adapter: one EventSource per session stream. The browser's own retry is
 * disabled (close on error) because the state machine owns reconnects and the
 * resume cursor. Malformed messages are dropped.
 */
export const openEventSource: StreamOpener = (url, handlers) => {
  if (isDesktopRuntime()) {
    return openFetchStream(url, handlers);
  }
  const source = new EventSource(url, { withCredentials: true });
  source.onopen = () => {
    handlers.onOpen();
  };
  source.onerror = () => {
    source.close();
    handlers.onError();
  };
  for (const name of SESSION_EVENT_NAMES) {
    source.addEventListener(name, (message) => {
      const event = parseSessionMessage(name, message.data);
      if (event !== undefined) {
        handlers.onEvent(event);
      }
    });
  }
  return {
    close: () => {
      source.close();
    },
  };
};
