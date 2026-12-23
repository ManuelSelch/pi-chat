// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GlobalKeyboardController } from "../GlobalKeyboardController.js";

const fixture = vi.hoisted(() => ({
  chat: { state: { prompts: [] as object[], status: "idle" }, minimized: false, abort: vi.fn() },
  overlays: {
    state: { projects: false }, anyOpen: false, projectsPresentation: "sidebar",
    close: vi.fn(), toggle: vi.fn(),
  },
  panel: { expanded: false, restore: vi.fn() },
  focusComposer: vi.fn(),
}));
vi.mock("../../AppControllerContext.js", () => ({ useAppController: () => fixture.chat }));
vi.mock("../../overlays/OverlayController.js", () => ({ useOverlays: () => fixture.overlays }));
vi.mock("../../plugins/SidePanelProvider.js", () => ({ useSidePanel: () => fixture.panel }));
vi.mock("../../../hooks/composer-focus.js", async importOriginal => ({
  ...await importOriginal<typeof import("../../../hooks/composer-focus.js")>(),
  focusComposer: fixture.focusComposer,
}));

beforeEach(() => {
  vi.clearAllMocks();
  fixture.chat.state = { prompts: [], status: "idle" };
  fixture.chat.minimized = false;
  fixture.overlays.state.projects = false;
  fixture.overlays.anyOpen = false;
  fixture.overlays.projectsPresentation = "sidebar";
});
afterEach(cleanup);

function mount() {
  return render(<><GlobalKeyboardController /><textarea aria-label="Draft" /></>);
}
function press(overrides: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key: "b", metaKey: true, bubbles: true, cancelable: true, ...overrides });
  fireEvent(screen.getByRole("textbox"), event);
  return event;
}

it.each([{ metaKey: true }, { metaKey: false, ctrlKey: true }])("handles the shortcut from a text field (%j)", modifiers => {
  mount();

  const event = press(modifiers);

  expect(event.defaultPrevented).toBe(true);
  expect(fixture.overlays.toggle).toHaveBeenCalledExactlyOnceWith("projects");
  expect(fixture.focusComposer).toHaveBeenCalledOnce();
  expect(fixture.chat.abort).not.toHaveBeenCalled();
});

it.each([
  { metaKey: false }, { key: "k" }, { altKey: true }, { shiftKey: true },
  { ctrlKey: true }, { isComposing: true }, { repeat: true },
])("ignores unrelated or unsafe key events (%j)", overrides => {
  mount();

  const event = press(overrides);

  expect(event.defaultPrevented).toBe(false);
  expect(fixture.overlays.toggle).not.toHaveBeenCalled();
  expect(fixture.focusComposer).not.toHaveBeenCalled();
});

it("respects a key event already handled by an editor", () => {
  mount();
  const event = new KeyboardEvent("keydown", { key: "b", metaKey: true, bubbles: true, cancelable: true });
  event.preventDefault();

  fireEvent(screen.getByRole("textbox"), event);

  expect(fixture.overlays.toggle).not.toHaveBeenCalled();
});

it.each(["drawer", "overlay", "prompt", "dialog"])("does not toggle during %s ownership", owner => {
  if (owner === "drawer") fixture.overlays.projectsPresentation = "drawer";
  if (owner === "overlay") fixture.overlays.anyOpen = true;
  if (owner === "prompt") {
    fixture.chat.state.prompts = [{}];
    fixture.chat.minimized = true;
  }
  mount();
  if (owner === "dialog") render(<div role="dialog" />);

  const event = press();

  expect(event.defaultPrevented).toBe(false);
  expect(fixture.overlays.toggle).not.toHaveBeenCalled();
  expect(fixture.focusComposer).not.toHaveBeenCalled();
});

it("uses current overlay state and removes its listener on unmount", () => {
  const view = mount();
  fixture.overlays.anyOpen = true;
  view.rerender(<><GlobalKeyboardController /><textarea aria-label="Draft" /></>);

  press();
  expect(fixture.overlays.toggle).not.toHaveBeenCalled();

  view.unmount();
  fireEvent.keyDown(document.body, { key: "b", metaKey: true });
  expect(fixture.overlays.toggle).not.toHaveBeenCalled();
});
