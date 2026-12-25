import { createElement, Fragment, Profiler, useLayoutEffect } from "react";
import { act, cleanup, fireEvent, render, type RenderResult } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { expect, vi } from "vitest";
import { AppControllerProvider, useAppController, type AppController } from "../../../src/web/app/AppControllerContext.js";
import { FileActionsProvider } from "../../../src/web/features/chat/markdown/stores/FileActions.js";
import { MessageListContainer } from "../../../src/web/features/chat/transcript/components/MessageListContainer.js";
import { FakeBrowserWebSocket as Socket } from "../fake-browser-websocket.js";
import { coreEvent, snapshotData } from "../v2-fixtures.js";

function Observer({ capture }: { capture: (controller: AppController) => void }) {
  const controller = useAppController();
  useLayoutEffect(() => capture(controller));
  return null;
}

/** Real SDK/store/transcript; only transport, layout and time are controlled. */
export class TranscriptStreamingDriver {
  private controller!: AppController;
  private view!: RenderResult;
  private socket!: Socket;
  private sequence = 0;
  private presentations: string[] = [];
  private readonly pending = new Set<ReturnType<typeof setTimeout>>();
  private readonly capture = (controller: AppController) => { this.controller = controller; };
  private readonly openFile = async () => {};

  start(): void {
    vi.useFakeTimers();
    Socket.instances = [];
    vi.stubGlobal("WebSocket", Socket);
    vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => {});
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    // Track all short deadlines, including rescheduled presentation delays
    // below 50 ms. Reconnects/watchdogs are longer; RAF has its own scheduler.
    // This assertion is deliberately stricter than checking one exact delay.
    const schedule = globalThis.setTimeout;
    const cancel = globalThis.clearTimeout;
    vi.spyOn(globalThis, "setTimeout").mockImplementation((callback, delay, ...args) => {
      const handle = schedule(() => {
        this.pending.delete(handle);
        callback(...args);
      }, delay);
      if (delay !== undefined && delay >= 0 && delay <= 50) this.pending.add(handle);
      return handle;
    });
    vi.spyOn(globalThis, "clearTimeout").mockImplementation(handle => {
      this.pending.delete(handle as ReturnType<typeof setTimeout>);
      cancel(handle);
    });
    this.view = render(this.tree(true));
    act(() => void vi.advanceTimersByTime(0));
    this.socket = Socket.current;
    act(() => {
      this.socket.acceptConnection();
      this.socket.initialize(["first", "second"].map(sessionId => snapshotData({
        sessionId,
        projectPath: `/${sessionId}`,
        runtime: { status: "running" },
        messages: [{ id: `${sessionId}-history`, role: "assistant", text: `History ${sessionId}` }],
      })));
    });
    this.focusSession("first");
  }

  dispose(): void {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }

  receiveText(text: string): void {
    act(() => this.socket.deliver(coreEvent("message.delta", { runId: "run", delta: text }, "first", ++this.sequence)));
    this.recordPresentation();
  }

  receiveThinking(text: string): void {
    act(() => this.socket.deliver(coreEvent("message.thinking.delta", { runId: "run", delta: text }, "first", ++this.sequence)));
    this.recordPresentation();
  }

  advanceTime(milliseconds: number): void {
    act(() => void vi.advanceTimersByTime(milliseconds));
    this.recordPresentation();
  }

  finalize(text: string, thinking?: string): void {
    act(() => this.socket.deliver(coreEvent("message.finalized", {
      runId: "run", message: { id: "final", role: "assistant", text, ...(thinking ? { thinking } : {}) },
    }, "first", ++this.sequence)));
    this.recordPresentation();
  }

  focusSession(session: "first" | "second"): void {
    act(() => this.controller.focusTab(session));
    this.recordPresentation();
  }

  disconnect(): void {
    act(() => this.socket.close());
    this.recordPresentation();
  }

  unmountTranscript(): void {
    this.view.rerender(this.tree(false));
  }

  startSelectingDraft(): void {
    fireEvent.mouseDown(this.draftParagraph(), { button: 0 });
  }

  selectDraftText(length: number): void {
    const text = this.draftParagraph().firstChild!;
    document.getSelection()!.setBaseAndExtent(text, 0, text, length);
    fireEvent(document, new Event("selectionchange"));
  }

  finishSelecting(): void {
    fireEvent.mouseUp(window, { button: 0 });
  }

  clearSelection(): void {
    document.getSelection()!.removeAllRanges();
    fireEvent(document, new Event("selectionchange"));
  }

  shouldHaveSelectedText(text: string): void {
    expect(document.getSelection()?.toString()).toBe(text);
  }

  shouldShowDraft(text: string, thinking = ""): void {
    expect(this.visibleDraft()).toEqual({ text, thinking });
  }

  shouldHaveAuthoritativeDraft(text: string, thinking = ""): void {
    expect(this.controller.app.sessions.first?.draft).toMatchObject({ text, thinking });
  }

  shouldHaveDraftPresentationCount(count: number): void {
    expect(this.presentations).toHaveLength(count);
  }

  shouldShowFinalReply(text: string, thinking = ""): void {
    const history = this.view.container.querySelector("section");
    expect(history?.textContent).toContain(text);
    if (thinking) expect(history?.textContent).toContain(thinking);
  }

  shouldHaveNoDraft(): void {
    expect(this.visibleDraft()).toBeUndefined();
  }

  shouldShowSessionHistory(session: "first" | "second"): void {
    expect(this.controller.app.activeSessionId).toBe(session);
    expect(this.view.container.querySelector("section")?.textContent).toContain(`History ${session}`);
    expect(this.view.container.querySelector("section")?.textContent).not.toContain(`History ${session === "first" ? "second" : "first"}`);
  }

  shouldHavePendingPresentation(): void {
    expect(this.pending.size).toBe(1);
  }

  shouldHaveNoPendingPresentation(): void {
    expect(this.pending.size).toBe(0);
  }

  private tree(showTranscript: boolean) {
    return createElement(MantineProvider, null,
      createElement(AppControllerProvider, null,
        createElement(FileActionsProvider, { openFile: this.openFile, children: createElement(Fragment, null,
          createElement(Observer, { capture: this.capture }),
          showTranscript ? createElement(Profiler, { id: "transcript", onRender: () => this.recordPresentation() }, createElement(MessageListContainer, { footerHeight: 100 })) : null) })));
  }

  private draftParagraph(): HTMLElement {
    return this.view.container.querySelector(".markdown:has(.stream-cursor) p")!;
  }

  private visibleDraft() {
    const cursor = this.view?.container.querySelector(".stream-cursor");
    const reasoning = this.view?.container.querySelector(".thinking-live")?.closest("details")?.querySelector(".markdown-thinking");
    if (!cursor && !reasoning) return undefined;
    return {
      text: cursor?.parentElement?.textContent ?? "",
      thinking: reasoning?.textContent ?? "",
    };
  }

  private recordPresentation(): void {
    const draft = this.visibleDraft();
    if (!draft) return;
    const key = JSON.stringify([this.controller.app.activeSessionId, draft]);
    if (key !== this.presentations.at(-1)) this.presentations.push(key);
  }
}
