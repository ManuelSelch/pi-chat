// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useTranscriptSelection } from "../hooks/use-transcript-selection.js";

function Transcript() {
  const { transcriptRef, paused } = useTranscriptSelection("session", true);
  return <div ref={transcriptRef} data-paused={paused}>Select this reply</div>;
}

afterEach(() => {
  document.getSelection()?.removeAllRanges();
  cleanup();
  vi.restoreAllMocks();
});

it("holds streaming without inspecting intermediate drag ranges, then tracks the final selection", () => {
  render(<Transcript />);
  const transcript = screen.getByText("Select this reply");
  const selection = document.getSelection()!;
  const getRange = vi.spyOn(selection, "getRangeAt");
  fireEvent.mouseDown(transcript, { button: 0 });

  const text = transcript.firstChild!;
  selection.setBaseAndExtent(text, 0, text, 6);
  fireEvent(document, new Event("selectionchange"));
  selection.setBaseAndExtent(text, 0, text, 11);
  fireEvent(document, new Event("selectionchange"));

  expect(transcript.dataset.paused).toBe("true");
  expect(getRange).not.toHaveBeenCalled();

  fireEvent.mouseUp(window, { button: 0 });

  expect(getRange).toHaveBeenCalledOnce();
  expect(transcript.dataset.paused).toBe("true");
  expect(selection.toString()).toBe("Select this");

  selection.removeAllRanges();
  fireEvent(document, new Event("selectionchange"));

  expect(transcript.dataset.paused).toBe("false");
});
