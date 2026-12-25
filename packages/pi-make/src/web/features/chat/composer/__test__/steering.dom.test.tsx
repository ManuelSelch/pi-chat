// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WidgetDisclosureProvider } from "../../../extensions/widgets/stores/WidgetDisclosureProvider.js";
import { SessionDraftProvider } from "../../../sessions/drafts/stores/SessionDraftProvider.js";
import { SessionActionsProvider } from "../../../sessions/actions/stores/SessionActionsProvider.js";
import { ComposerContainer as ActualComposerContainer } from "../components/ComposerContainer.js";
import { initialChatState, type ChatState } from "../../../../app/stores/chat-state.js";

const chat = {
  promptPresentation: { minimized: false, prompt: undefined },
  app: { activeSessionId: "s1", tabs: [{ sessionId: "s1" }], tabsKnown: true, openingTabs: 0, closingSessionIds: [], connection: "open", appFeatures: [] },
  state: { ...initialChatState, status: "running" } as ChatState,
  inbox: { pending: false, archive: vi.fn() },
  prompt: vi.fn(), completeCommandArguments: vi.fn(async () => []),
};
vi.mock("../../../../app/AppControllerContext.js", () => ({ useAppController: () => chat }));
vi.mock("../../../../components/confirm/ConfirmDialogProvider.js", () => ({ useConfirmDialog: () => ({ confirm: vi.fn() }) }));
vi.mock("../../../../app/overlays/OverlayController.js", () => ({ useOverlays: () => ({ anyOpen: false }) }));
function ComposerContainer(props: { onHeightChange: (height: number) => void; widgetsDocked: boolean }) {
  return <WidgetDisclosureProvider><SessionDraftProvider><SessionActionsProvider><ActualComposerContainer {...props} /></SessionActionsProvider></SessionDraftProvider></WidgetDisclosureProvider>;
}
function mount() { return render(<MantineProvider><ComposerContainer widgetsDocked={false} onHeightChange={() => {}} /></MantineProvider>); }
function enter(text: string) {
  const input = screen.getByRole("textbox") as HTMLTextAreaElement;
  fireEvent.change(input, { target: { value: text } });
  if (screen.queryByRole("listbox")) fireEvent.keyDown(input, { key: "Escape" });
  fireEvent.keyDown(input, { key: "Enter" });
  return input;
}
beforeEach(() => {
  Object.defineProperty(document, "fonts", { configurable: true, value: { addEventListener: vi.fn(), removeEventListener: vi.fn() } });
  chat.state = { ...initialChatState, status: "running" };
  chat.app.connection = "open";
  chat.app.activeSessionId = "s1";
  chat.app.openingTabs = 0;
  chat.app.tabsKnown = true;
  vi.clearAllMocks();
});
afterEach(cleanup);
describe("composer widgets", () => {
  it("uses the responsive grid only above the composer", () => {
    chat.state = { ...chat.state, widgets: [
      { key: "above", placement: "aboveEditor", lines: ["Above"] },
      { key: "below", placement: "belowEditor", lines: ["Below"] },
    ] };
    mount();
    const above = screen.getByRole("button", { name: "above" }).parentElement!.parentElement!;
    const below = screen.getByRole("button", { name: "below" }).parentElement!.parentElement!;
    // The column rule lives in the stylesheet, keyed on these classes.
    expect(above.className).toContain("widget-grid-rows");
    expect(above.parentElement!.className).toContain("widget-grid");
    expect(above.style.maxHeight).toBe("");
    expect(below.className).not.toContain("widget-grid-rows");
  });
});

describe("loading composer", () => {
  it("disables input until the first session has finished opening, then focuses it", () => {
    chat.app.activeSessionId = "";
    chat.app.openingTabs = 1;
    chat.state = { ...initialChatState };
    const view = mount();
    const input = screen.getByRole("textbox") as HTMLTextAreaElement;
    expect(input.disabled).toBe(true);
    expect(input.placeholder).toBe("Loading session…");
    fireEvent.change(input, { target: { value: "Too early" } });
    fireEvent.submit(input.closest("form")!);
    expect(chat.prompt).not.toHaveBeenCalled();
    expect(input.value).toBe("");

    chat.app.activeSessionId = "s2";
    chat.app.openingTabs = 0;
    chat.state = { ...initialChatState, status: "idle" };
    view.rerender(<MantineProvider><ComposerContainer widgetsDocked={false} onHeightChange={() => {}} /></MantineProvider>);
    expect(input.disabled).toBe(false);
    expect(document.activeElement).toBe(input);
    expect(enter("Ready now").value).toBe("");
    expect(chat.prompt).toHaveBeenCalledExactlyOnceWith("Ready now");
  });

  it("disables the initial composer before any active session is known", () => {
    chat.app.activeSessionId = "";
    chat.app.tabsKnown = false;
    mount();
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).disabled).toBe(true);
  });

  it("preserves an existing draft while another session is opening", () => {
    const view = mount();
    const input = screen.getByRole("textbox") as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: "Keep this draft" } });
    chat.app.openingTabs = 1;
    view.rerender(<MantineProvider><ComposerContainer widgetsDocked={false} onHeightChange={() => {}} /></MantineProvider>);
    expect(input.disabled).toBe(true);
    fireEvent.submit(input.closest("form")!);
    expect(chat.prompt).not.toHaveBeenCalled();
    expect(input.value).toBe("Keep this draft");

    chat.app.openingTabs = 0;
    view.rerender(<MantineProvider><ComposerContainer widgetsDocked={false} onHeightChange={() => {}} /></MantineProvider>);
    expect(input.disabled).toBe(false);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("Keep this draft");
  });
});

describe("steering composer", () => {
  it("submits while running and clears the draft without keyboard helper text", () => {
    mount();
    expect(screen.getByPlaceholderText("Steer Pi…")).toBeTruthy();
    const input = enter("Use the native API");
    expect(chat.prompt).toHaveBeenCalledExactlyOnceWith("Use the native API");
    expect(input.value).toBe("");
    expect(screen.queryByText(/Enter to steer/)).toBeNull();
  });
  it("renders native pending messages in a bounded scroll area and removes consumed messages", () => {
    chat.state = { ...chat.state, steeringMessages: ["Keep keyboard shortcuts", "Do not add buttons"] };
    const view = mount();
    const panel = screen.getByRole("region", { name: "Queued steering" });
    expect(panel.textContent).toContain("Keep keyboard shortcuts");
    expect(panel.textContent).toContain("Do not add buttons");
    expect(panel.style.overflow).toBe("");
    expect(panel.style.maxHeight).toBe("");
    const list = panel.querySelector("ul")!;
    expect(list.style.overflowY).toBe("auto");
    expect(list.style.maxHeight).toBe("min(160px, 25dvh)");
    expect(list.style.overscrollBehaviorY).toBe("contain");
    chat.state = { ...chat.state, steeringMessages: [] };
    view.rerender(<MantineProvider><ComposerContainer widgetsDocked={false} onHeightChange={() => {}} /></MantineProvider>);
    expect(screen.queryByRole("region", { name: "Queued steering" })).toBeNull();
  });
  it.each(["wheel", "touchstart", "touchmove"] as const)("keeps queue %s gestures out of transcript follow handling", eventType => {
    chat.state = { ...chat.state, steeringMessages: ["Queued instruction"] };
    mount();
    const listener = vi.fn();
    window.addEventListener(eventType, listener);
    try {
      const list = screen.getByRole("region", { name: "Queued steering" }).querySelector("ul")!;
      fireEvent(list, new Event(eventType, { bubbles: true }));
      expect(listener).not.toHaveBeenCalled();

      fireEvent(screen.getByRole("textbox"), new Event(eventType, { bubbles: true }));
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(eventType, listener);
    }
  });

  it.each(["/reload", "/compact", "/new", "/skill:review"])("submits %s while running", text => {
    mount();
    expect(enter(text).value).toBe("");
    expect(chat.prompt).toHaveBeenCalledExactlyOnceWith(text);
  });
  it.each(["!pwd", "!!pwd"])("keeps busy bash %s in the draft", text => {
    mount();
    expect(enter(text).value).toBe(text);
    expect(chat.prompt).not.toHaveBeenCalled();
  });
  it.each(["aborting", "connecting"] as const)("does not submit while %s", status => {
    chat.state = { ...chat.state, status };
    mount();
    expect(enter("Wait").value).toBe("Wait");
    expect(chat.prompt).not.toHaveBeenCalled();
  });
  it("does not send while disconnected even if the last session state was running", () => {
    chat.app.connection = "connecting";
    mount();
    expect(enter("Wait").value).toBe("Wait");
    expect(chat.prompt).not.toHaveBeenCalled();
  });
});
