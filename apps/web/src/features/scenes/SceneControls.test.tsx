import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { useCallback, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { formatControlValue, PLAY_MS, SceneControls } from "./SceneControls";

const STAGED = {
  version: "2",
  model: {
    kind: "function",
    expr: "x*$stage",
    domain: [0, 1],
    params: { stage: { init: 0, range: [0, 3], step: 1 } },
    checks: [],
  },
  primitives: [
    { type: "axes", id: "ax", x: { range: [0, 1] }, y: { range: [0, 3] } },
    { type: "curve", id: "f", of: "model", on: "ax" },
  ],
  interaction: [
    { kind: "stepper", id: "i-stage", label: "Stage", sets: "stage", range: [0, 3], step: 1 },
  ],
};

describe("SceneControls", () => {
  it("formats a value to its step, never a float artefact", () => {
    expect(formatControlValue(0.1 + 0.2, 0.1)).toBe("0.3");
    expect(formatControlValue(2, 1)).toBe("2");
  });

  it("draws a stepper with its position and moves one stop at a time", () => {
    const onChange = vi.fn();
    render(<SceneControls spec={STAGED} params={{ stage: 1 }} onChange={onChange} />);
    expect(screen.getByText("2 of 4")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next: Stage" }));
    expect(onChange).toHaveBeenCalledWith("stage", 2);
    fireEvent.click(screen.getByRole("button", { name: "Previous: Stage" }));
    expect(onChange).toHaveBeenCalledWith("stage", 0);
    expect(screen.getByRole("button", { name: "Play Stage" })).toBeInTheDocument();
  });

  it("shows only the position of a stage stepper, never its raw value beside it", () => {
    render(<SceneControls spec={STAGED} params={{ stage: 2 }} onChange={vi.fn()} />);
    expect(screen.getByRole("status").textContent).toBe("3 of 4");
  });

  it("names a control the composer left unnamed in the learner's language, never by its param id", () => {
    render(<SceneControls spec={{ ...STAGED, interaction: [] }} params={{}} onChange={vi.fn()} />);
    expect(screen.getByRole("group", { name: "Step" })).toBeInTheDocument();
    expect(screen.queryByText("stage")).toBeNull();
  });

  it("draws nothing for a figure with no control", () => {
    const { container } = render(
      <SceneControls
        spec={{ ...STAGED, interaction: [], model: { ...STAGED.model, params: {} } }}
        params={{}}
        onChange={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

type Change = (param: string, value: number, playback?: boolean) => void;

/** Holds the params the way the card does, so the stepper's position follows each move. */
function Host({
  spec,
  onChange,
}: {
  readonly spec: unknown;
  readonly onChange: Change;
}): ReactNode {
  const [params, setParams] = useState<Readonly<Record<string, number>>>({ stage: 0 });
  const move = useCallback<Change>(
    (param, value, playback) => {
      setParams((current) => ({ ...current, [param]: value }));
      onChange(param, value, playback);
    },
    [onChange],
  );
  return <SceneControls spec={spec} params={params} onChange={move} />;
}

describe("SceneControls playback", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Runs the clock one stop at a time, so each stop renders before the next timer is set. */
  function playStops(count: number): void {
    for (let i = 0; i < count; i += 1) {
      act(() => {
        vi.advanceTimersByTime(PLAY_MS);
      });
    }
  }

  it("plays through the stages as playback moves, then reports the stop it ended on once", () => {
    const onChange = vi.fn();
    render(<Host spec={STAGED} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Play Stage" }));
    playStops(3);
    expect(onChange.mock.calls).toEqual([
      ["stage", 1, true],
      ["stage", 2, true],
      ["stage", 3, true],
      ["stage", 3, undefined],
    ]);
    expect(screen.getByRole("button", { name: "Play Stage" })).toBeInTheDocument();
  });

  it("pauses where it is and reports that stop once", () => {
    const onChange = vi.fn();
    render(<Host spec={STAGED} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Play Stage" }));
    playStops(1);
    fireEvent.click(screen.getByRole("button", { name: "Pause Stage" }));
    playStops(2);
    expect(onChange.mock.calls).toEqual([
      ["stage", 1, true],
      ["stage", 1, undefined],
    ]);
  });

  it("stops for a manual step, which sends its own change and no playback stop", () => {
    const onChange = vi.fn();
    render(<Host spec={STAGED} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Play Stage" }));
    playStops(1);
    fireEvent.click(screen.getByRole("button", { name: "Next: Stage" }));
    playStops(2);
    expect(onChange.mock.calls).toEqual([
      ["stage", 1, true],
      ["stage", 2, undefined],
    ]);
  });
});
