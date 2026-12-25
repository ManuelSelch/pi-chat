// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppOverlays } from "../AppOverlays.js";

const mocks = vi.hoisted(() => ({
  respondToPrompt: vi.fn(),
}));

vi.mock("../../AppControllerContext.js", () => ({
  useAppController: () => ({
    app: { serverInstanceId: "server", activeSessionId: "session" },
    state: { prompts: [{ id: "older" }, { id: "latest" }] },
    promptPresentation: { prompt: { id: "latest" }, respond: mocks.respondToPrompt },
    respondToPrompt: mocks.respondToPrompt,
  }),
}));
vi.mock("../../../features/extensions/prompts/components/PromptModal.js", () => ({
  PromptModal: ({ prompt, onRespond }: { prompt: { id: string }; onRespond: (id: string, result: { cancelled: boolean }) => void }) => (
    <button data-overlay="prompt" onClick={() => onRespond(prompt.id, { cancelled: true })}>Answer prompt</button>
  ),
}));
vi.mock("../../../features/sessions/quick-open/components/QuickOpenContainer.js", () => ({ QuickOpenContainer: ({ render }: { render: (content: ReactNode) => ReactNode }) => render(<div data-overlay="quick-open" />) }));
vi.mock("../WorkspaceNavigationContainer.js", () => ({ WorkspaceNavigationContainer: ({ search }: { search: ReactNode }) => search }));
vi.mock("../../../features/sessions/inbox/components/InboxContainer.js", () => ({ InboxContainer: () => <div data-overlay="sessions" /> }));
vi.mock("../../plugins/PluginProvider.js", () => ({ PluginOverlayOutlet: () => <div data-overlay="plugin" /> }));
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("AppOverlays composition", () => {
  it("assembles search alongside the other overlays", () => {
    const { container } = render(<AppOverlays />);
    expect([...container.querySelectorAll("[data-overlay]")].map((node) => node.getAttribute("data-overlay")))
      .toEqual(["prompt", "quick-open", "sessions", "plugin"]);
  });

  it("routes the latest runtime prompt to its owner", () => {
    render(<AppOverlays />);
    fireEvent.click(screen.getByText("Answer prompt"));
    expect(mocks.respondToPrompt).toHaveBeenCalledWith("latest", { cancelled: true });
  });
});
