// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { watchControlPlayback } from "./playback-visibility.js";
import { controlsView } from "./controls.js";
import { textFor } from "../../shared/i18n.js";
const temporal = {
  id: "time",
  kind: "slider" as const,
  param: "t",
  label: "Time",
  init: 0,
  min: 0,
  max: 10,
  step: 1,
  values: [],
  playable: true,
};
function fixture() {
  vi.useFakeTimers();
  let notify: IntersectionObserverCallback | undefined;
  const disconnect = vi.fn();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb: IntersectionObserverCallback) {
        notify = cb;
      }
      observe = vi.fn();
      disconnect = disconnect;
    },
  );
  const onInput = vi.fn(),
    onSettle = vi.fn(),
    figure = document.createElement("figure");
  const view = controlsView([temporal], {
    text: textFor({ locale: "en" }),
    reducedMotion: false,
    onInput,
    onSettle,
  });
  figure.append(view.el);
  view.setAvailable(true);
  return {
    view,
    figure,
    onInput,
    onSettle,
    disconnect,
    notify: (shown: boolean) => {
      notify?.(
        [
          {
            target: figure,
            isIntersecting: shown,
            boundingClientRect: new DOMRect(),
            intersectionRatio: Number(shown),
            intersectionRect: new DOMRect(),
            rootBounds: null,
            time: 0,
          },
        ],
        {} as IntersectionObserver,
      );
    },
  };
}
it("stops temporal input offscreen and on document hiding without recording a fabricated settle", () => {
  const { view, figure, onInput, onSettle, disconnect, notify } = fixture();
  const stop = watchControlPlayback(view, figure),
    button = view.el.querySelector<HTMLButtonElement>(".ctl-play");
  button?.click();
  vi.advanceTimersByTime(90);
  expect(onInput).toHaveBeenCalledTimes(1);
  notify(false);
  vi.advanceTimersByTime(900);
  expect(onInput).toHaveBeenCalledTimes(1);
  notify(true);
  button?.click();
  vi.advanceTimersByTime(90);
  expect(onInput).toHaveBeenCalledTimes(2);
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  document.dispatchEvent(new Event("visibilitychange"));
  vi.advanceTimersByTime(900);
  expect(onInput).toHaveBeenCalledTimes(2);
  expect(onSettle).not.toHaveBeenCalled();
  stop();
  view.dispose();
  expect(disconnect).toHaveBeenCalledOnce();
  visibility.mockRestore();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
