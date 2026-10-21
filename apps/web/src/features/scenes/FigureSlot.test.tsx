import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MOMENT_ID, makeMoment, TURN_ID } from "../../test/fixtures";
import { conversationStore } from "../session/conversation/conversationStore";
import { sceneSpecSchema } from "../session/contracts/scene-spec";
import { EVIDENCE_DEBOUNCE_MS } from "../session/evidenceEmitter";
import { EMPTY_THREAD, newFigure } from "../thread/threadData";
import { figureStates } from "../thread/threadScenes";
import { threadStore, useThreadStore } from "../thread/threadStore";
import { FigureSlot } from "./FigureSlot";
import { PLAY_MS } from "./SceneControls";

const { postTurn } = vi.hoisted(() => ({ postTurn: vi.fn() }));

// The turns path is the boundary under test; the canvas is not drawn in jsdom.
vi.mock("../session/api", () => ({
  postFocus: vi.fn(),
  postPin: vi.fn(),
  turnApi: { createThread: vi.fn(), createSession: vi.fn(), postTurn },
}));
vi.mock("../moments/scene/SceneView", () => ({ SceneView: () => null }));

/** A stepper over four stages, 0 to 3. */
const STAGED = sceneSpecSchema.parse({
  version: "2",
  model: {
    kind: "function",
    expr: "x*$stage",
    domain: [0, 1],
    params: { stage: { init: 0, range: [0, 3], step: 1 } },
    checks: [{ kind: "equals" }],
  },
  primitives: [
    { type: "axes", id: "ax", x: { range: [0, 1] }, y: { range: [0, 3] } },
    { type: "curve", id: "f", of: "model", on: "ax" },
  ],
  interaction: [
    { kind: "stepper", id: "i-stage", label: "Stage", sets: "stage", range: [0, 3], step: 1 },
  ],
});

function seedFigure(): void {
  const figure = newFigure({ ...makeMoment(MOMENT_ID, 1, "Figura 1"), spec: STAGED }, TURN_ID);
  threadStore.setState({
    ...EMPTY_THREAD,
    figures: { [MOMENT_ID]: { ...figure, status: "ready", params: { stage: 0 } } },
    figureOrder: [MOMENT_ID],
  });
}

/** Reads the figure from the thread store as the card does, so a move re-renders the stepper. */
function LiveFigure(): ReactNode {
  const figure = useThreadStore((state) => state.figures[MOMENT_ID]);
  const state = figure === undefined ? undefined : figureStates([figure]).at(-1);
  return state === undefined ? null : <FigureSlot state={state} frameKey={MOMENT_ID} index={0} />;
}

/** Runs the clock one stop at a time, so each stop renders before the next timer is set. */
function playStops(count: number): void {
  for (let i = 0; i < count; i += 1) {
    act(() => {
      vi.advanceTimersByTime(PLAY_MS);
    });
  }
}

function settleDebounce(): void {
  act(() => {
    vi.advanceTimersByTime(EVIDENCE_DEBOUNCE_MS);
  });
}

describe("FigureSlot playback", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    postTurn.mockClear();
    conversationStore.getState().setSessionId("session-1");
    seedFigure();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends one evidence post for a run of played stages, once it stops", () => {
    render(<LiveFigure />);
    fireEvent.click(screen.getByRole("button", { name: "Play Stage" }));
    playStops(2);
    expect(postTurn).not.toHaveBeenCalled();
    playStops(1);
    expect(postTurn).not.toHaveBeenCalled();
    settleDebounce();
    expect(postTurn).toHaveBeenCalledTimes(1);
    expect(postTurn).toHaveBeenCalledWith(
      "session-1",
      expect.objectContaining({
        modality: "gesture",
        fromMomentId: MOMENT_ID,
        gesture: { kind: "control_change", param: "stage", value: 3 },
      }),
    );
  });

  it("sends one evidence post for a manual step", () => {
    render(<LiveFigure />);
    fireEvent.click(screen.getByRole("button", { name: "Next: Stage" }));
    expect(postTurn).not.toHaveBeenCalled();
    settleDebounce();
    expect(postTurn).toHaveBeenCalledTimes(1);
    expect(postTurn).toHaveBeenCalledWith(
      "session-1",
      expect.objectContaining({ gesture: { kind: "control_change", param: "stage", value: 1 } }),
    );
  });

  it("a manual step during playback stops the run and posts only that step", () => {
    render(<LiveFigure />);
    fireEvent.click(screen.getByRole("button", { name: "Play Stage" }));
    playStops(1);
    fireEvent.click(screen.getByRole("button", { name: "Next: Stage" }));
    playStops(3);
    settleDebounce();
    expect(postTurn).toHaveBeenCalledTimes(1);
    expect(postTurn).toHaveBeenCalledWith(
      "session-1",
      expect.objectContaining({ gesture: { kind: "control_change", param: "stage", value: 2 } }),
    );
  });
});
