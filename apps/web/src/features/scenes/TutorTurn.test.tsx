import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { SayEntry } from "../thread/threadScenes";
import { TutorTurn } from "./TutorTurn";

const ENTRY: SayEntry = {
  kind: "say",
  key: "tutor-1",
  text: "",
  question: null,
  streaming: false,
  notes: [],
  memory: null,
  past: false,
  open: false,
};

describe("TutorTurn", () => {
  it("shows a system notice, not a tutor line, when a turn ended with no text", () => {
    render(<TutorTurn entry={{ ...ENTRY, notes: ["fallback"] }} />);
    expect(screen.getByRole("status")).toHaveTextContent("The tutor could not answer this turn.");
    expect(screen.queryByText("Fallback answer.")).not.toBeInTheDocument();
  });

  it("keeps the fallback as a plain note when the tutor did say something", () => {
    render(<TutorTurn entry={{ ...ENTRY, text: "Look at the figure.", notes: ["fallback"] }} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByText("Look at the figure.")).toBeInTheDocument();
    expect(screen.getByText("Fallback answer.")).toBeInTheDocument();
  });

  it("sets the question apart and marks it open while it waits for the learner", () => {
    const { container } = render(
      <TutorTurn
        entry={{ ...ENTRY, text: "Look at it.", question: "What changes?", open: true }}
      />,
    );
    expect(screen.getByText("Question")).toBeInTheDocument();
    expect(screen.getByText("What changes?")).toBeInTheDocument();
    expect(container.querySelector(".question--open")).not.toBeNull();
  });

  it("quiets a turn the conversation has moved past", () => {
    const { container } = render(
      <TutorTurn entry={{ ...ENTRY, text: "Earlier.", question: "Then?", past: true }} />,
    );
    expect(container.querySelector(".say--past")).not.toBeNull();
    expect(container.querySelector(".question--open")).toBeNull();
  });
});
