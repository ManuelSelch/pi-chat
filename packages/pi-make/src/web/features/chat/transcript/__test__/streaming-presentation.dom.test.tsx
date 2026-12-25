/** @vitest-environment jsdom */
import { afterEach, beforeEach, it, vi } from "vitest";
import { TranscriptStreamingDriver } from "../../../../../../testing/infra/ui/transcript-streaming-driver.js";

// Real memoized renderer, synchronously loaded so DOM assertions measure presentation.
vi.mock("../../markdown/components/MarkdownLazy.js", async () => import("../../markdown/components/Markdown.js"));
let transcript: TranscriptStreamingDriver;
beforeEach(() => {
  transcript = new TranscriptStreamingDriver();
  transcript.start();
});
afterEach(() => transcript.dispose());

it("shows the first chunk immediately and groups subsequent text and reasoning into one 50 ms update", () => {
  transcript.receiveText("Hello");
  transcript.shouldShowDraft("Hello");

  transcript.receiveText(" world");
  transcript.receiveThinking("Considering the result");
  transcript.advanceTime(49);

  transcript.shouldHaveAuthoritativeDraft("Hello world", "Considering the result");
  transcript.shouldShowDraft("Hello");
  transcript.shouldHaveDraftPresentationCount(1);

  transcript.advanceTime(1);

  transcript.shouldShowDraft("Hello world", "Considering the result");
  transcript.shouldHaveDraftPresentationCount(2);
});

it("updates during a continuous stream instead of waiting for the stream to pause", () => {
  transcript.receiveText("A");

  for (const chunk of ["B", "C", "D", "E"]) {
    transcript.advanceTime(10);
    transcript.receiveText(chunk);
  }
  transcript.advanceTime(10);

  transcript.shouldShowDraft("ABCDE");
  transcript.shouldHaveDraftPresentationCount(2);
});

it("cancels a pending draft render while selection starts and catches up when the gesture ends without a range", () => {
  transcript.receiveText("Visible");
  transcript.receiveText(" queued");
  transcript.shouldHavePendingPresentation();

  transcript.startSelectingDraft();
  transcript.receiveText(" during drag");
  transcript.advanceTime(100);

  transcript.shouldShowDraft("Visible");
  transcript.shouldHaveAuthoritativeDraft("Visible queued during drag");
  transcript.shouldHaveNoPendingPresentation();

  transcript.finishSelecting();
  transcript.advanceTime(0);

  transcript.shouldShowDraft("Visible queued during drag");
});

it("keeps selected draft text copyable even when the reply finalizes", () => {
  transcript.receiveText("Selected text");
  transcript.startSelectingDraft();
  transcript.selectDraftText(8);
  transcript.finishSelecting();

  transcript.finalize("The final answer is different");
  transcript.advanceTime(100);

  transcript.shouldHaveSelectedText("Selected");
  transcript.shouldShowDraft("Selected text");

  transcript.clearSelection();

  transcript.shouldShowFinalReply("The final answer is different");
  transcript.shouldHaveNoDraft();
});

it("shows reasoning immediately when it is the first streamed content", () => {
  transcript.receiveThinking("Let me check");
  transcript.shouldShowDraft("", "Let me check");

  transcript.receiveThinking(" carefully");
  transcript.advanceTime(50);

  transcript.shouldShowDraft("", "Let me check carefully");
  transcript.shouldHaveAuthoritativeDraft("", "Let me check carefully");
});

it("shows the authoritative final reply immediately and never restores a buffered partial", () => {
  transcript.receiveThinking("First thought");
  transcript.advanceTime(10);
  transcript.receiveText("Partial");
  transcript.receiveThinking(" and another thought");
  transcript.shouldHavePendingPresentation();

  transcript.finalize("Complete answer", "Final reasoning");

  transcript.shouldShowFinalReply("Complete answer", "Final reasoning");
  transcript.shouldHaveNoDraft();
  transcript.shouldHaveNoPendingPresentation();

  transcript.advanceTime(100);

  transcript.shouldShowFinalReply("Complete answer", "Final reasoning");
  transcript.shouldHaveNoDraft();
});

it("switches sessions immediately and restores the latest draft without leaking buffered content", () => {
  transcript.receiveText("First");
  transcript.receiveText(" latest");

  transcript.focusSession("second");

  transcript.shouldShowSessionHistory("second");
  transcript.shouldHaveNoDraft();
  transcript.advanceTime(100);
  transcript.shouldShowSessionHistory("second");

  transcript.focusSession("first");

  transcript.shouldShowDraft("First latest");
  transcript.shouldHaveAuthoritativeDraft("First latest");
});

it("releases a held selection when switching sessions", () => {
  transcript.receiveText("Selected text");
  transcript.startSelectingDraft();
  transcript.selectDraftText(8);
  transcript.finishSelecting();
  transcript.receiveText(" and more");

  transcript.focusSession("second");

  transcript.shouldShowSessionHistory("second");
  transcript.shouldHaveNoDraft();

  transcript.focusSession("first");

  transcript.shouldShowDraft("Selected text and more");
});

it("discards buffered presentation on disconnect instead of reviving a stale partial", () => {
  transcript.receiveText("Visible");
  transcript.advanceTime(10);
  transcript.receiveText(" pending");
  transcript.shouldHavePendingPresentation();

  transcript.disconnect();

  transcript.shouldHaveNoDraft();
  transcript.shouldHaveNoPendingPresentation();

  transcript.advanceTime(100);

  transcript.shouldHaveNoDraft();
});

it("cancels pending presentation when the transcript unmounts without delaying SDK consumption", () => {
  transcript.receiveText("Visible");
  transcript.advanceTime(10);
  transcript.receiveText(" pending");
  transcript.shouldHaveAuthoritativeDraft("Visible pending");
  transcript.shouldHavePendingPresentation();

  transcript.unmountTranscript();

  transcript.shouldHaveNoPendingPresentation();
  transcript.advanceTime(100);
  transcript.shouldHaveAuthoritativeDraft("Visible pending");
});
