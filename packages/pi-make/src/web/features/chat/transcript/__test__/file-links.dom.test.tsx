// @vitest-environment jsdom
import { createElement } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppControllerProvider, useAppController } from "../../../../app/AppControllerContext.js";
import { FileActionsProvider } from "../../markdown/stores/FileActions.js";
import { MessageListContainer } from "../components/MessageListContainer.js";
import { FakeBrowserWebSocket as Socket } from "../../../../../../testing/infra/fake-browser-websocket.js";
import { snapshotData, coreEvent, presentationEvent } from "../../../../../../testing/infra/v2-fixtures.js";
const renders = vi.hoisted(() => vi.fn());
const openFile = vi.fn(async (_sessionId: string, _path: string, _line?: number, _endLine?: number) => {});
// Load the real memoized renderer synchronously for deterministic render counts.
vi.mock("../../markdown/components/MarkdownLazy.js", async () => import("../../markdown/components/Markdown.js"));
vi.mock("react-markdown", async () => {
  const actual = await vi.importActual<typeof import("react-markdown")>("react-markdown");
  return { ...actual, default: (props: Parameters<typeof actual.default>[0]) => { renders(props.children); return createElement(actual.default, props); } };
});
beforeEach(() => {
  vi.useFakeTimers(); Socket.instances = [];
  vi.stubGlobal("WebSocket", Socket);
  HTMLElement.prototype.scrollIntoView = vi.fn();
  renders.mockClear(); openFile.mockClear();
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const historicalText = "[Historical file](./report.ts#L2-L4)";
function Switch() { const chat = useAppController(); return <><button onClick={() => chat.focusTab("first")}>Focus first</button><button onClick={() => chat.focusTab("second")}>Focus second</button></>; }
function start() {
  render(<MantineProvider><AppControllerProvider><FileActionsProvider openFile={openFile}><Switch /><MessageListContainer footerHeight={100} /></FileActionsProvider></AppControllerProvider></MantineProvider>);
  act(() => void vi.advanceTimersByTime(0));
  const socket = Socket.current;
  act(() => { socket.acceptConnection(); socket.initialize([snapshotData({ sessionId: "first", projectPath: "/first", runtime: { status: "running" }, messages: [
    { id: "old", role: "assistant", text: historicalText, thinking: "[Thinking file](./thought.md)" },
    { id: "custom", role: "custom", customType: "test", text: "[Custom file](./custom.md)" },
    { id: "user", role: "user", text: "[User file](./user.md)" },
  ] }), snapshotData({ sessionId: "second", projectPath: "/second", messages: [{ id: "second-old", role: "assistant", text: historicalText }] })]); });
  fireEvent.click(screen.getByRole("button", { name: "Focus first" }));
  return socket;
}
describe("transcript file actions", () => {
  it("does not reparse historical Markdown during tokens, footer, widgets or catalogue updates", () => {
    const socket = start();
    expect(renders.mock.calls.filter(([text]) => text === historicalText)).toHaveLength(1);
    act(() => {
      socket.deliver(coreEvent("message.delta", { runId: "r", delta: "streamed token" }, "first", 1));
      socket.deliver(presentationEvent({ footer: [{ key: "status", text: "Working", align: "left", variant: "plain" }] }, "first", 2));
      socket.deliver(presentationEvent({ widgets: [{ key: "todo", lines: ["New todo"], placement: "aboveEditor" }] }, "first", 3));
      socket.deliver({ version: 2, type: "event", event: "project.list.changed", serverInstanceId: "process", data: { revision: 1, catalogue: { projects: [] } } });
    });
    expect(renders.mock.calls.filter(([text]) => text === historicalText)).toHaveLength(1);
    fireEvent.click(screen.getByRole("link", { name: "Historical file" }));
    expect(openFile).toHaveBeenCalledWith("first", "./report.ts", 2, 4);
    expect(socket.requests.slice(1)).toHaveLength(0);
  });

  it("opens assistant/thinking/custom/user links without prompt messages and allows repeated navigation", async () => {
    const socket = start();
    for (const name of ["Historical file", "Thinking file", "Custom file", "User file"]) {
      const link = screen.getByRole("link", { name, hidden: true });
      expect(link.getAttribute("href")).not.toBeNull(); // Native anchors retain Enter activation.
      fireEvent.click(link); fireEvent.click(link);
    }
    expect(openFile.mock.calls).toEqual([
      ["first", "./report.ts", 2, 4], ["first", "./report.ts", 2, 4],
      ["first", "./thought.md"], ["first", "./thought.md"],
      ["first", "./custom.md"], ["first", "./custom.md"],
      ["first", "./user.md"], ["first", "./user.md"],
    ]);
    expect(socket.requests.slice(1)).toHaveLength(0);
    await act(async () => {});
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows structured plugin failures outside chat history", async () => {
    const socket = start();
    openFile.mockRejectedValueOnce(new Error("File not found on the server."));
    fireEvent.click(screen.getByRole("link", { name: "Historical file" }));

    await act(async () => {});

    expect(screen.getByRole("alert").textContent).toContain("File not found on the server.");
    expect(socket.requests.slice(1)).toHaveLength(0);
  });

  it("captures the new session after switching tabs", () => {
    start();
    fireEvent.click(screen.getByRole("button", { name: "Focus second" }));
    fireEvent.click(screen.getByRole("link", { name: "Historical file" }));
    expect(openFile).toHaveBeenCalledWith("second", "./report.ts", 2, 4);
  });
});
