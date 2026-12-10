// @vitest-environment jsdom
import { createFolderClient } from "@manuelselch/pi-plugin-folder-opening/web";
import { MantineProvider } from "@mantine/core";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PiClient } from "@manuelselch/pi-sdk";
import { usePiChat } from "../hooks/use-pi-chat.js";
import { AppControllerProvider, useAppController } from "../AppControllerContext.js";
import { SessionActionsProvider } from "../../features/sessions/actions/stores/SessionActionsProvider.js";
import { ComposerContainer } from "../../features/chat/composer/components/ComposerContainer.js";
import { FakeBrowserWebSocket as Socket } from "../../../../testing/infra/fake-browser-websocket.js";
import { snapshotData, coreEvent, summary } from "../../../../testing/infra/v2-fixtures.js";
import { FakeDiagnosticsEndpoint, FakeMainThread } from "../../../../testing/infra/fake-diagnostics.js";
vi.mock("../../components/confirm/ConfirmDialogProvider.js", () => ({ useConfirmDialog: () => ({ confirm: vi.fn() }) }));
vi.mock("../overlays/OverlayController.js", () => ({ useOverlays: () => ({ anyOpen: false }) }));
beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); Socket.instances = []; vi.stubGlobal("WebSocket", Socket); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); window.history.replaceState(null, "", "/"); });
async function timeOut(request: Promise<unknown>) { const rejected = expect(request).rejects.toMatchObject({ code: "timeout" }); await act(async () => vi.advanceTimersByTime(10_000)); await rejected; }
function connect(snapshots = [snapshotData({ sessionId: "s" })]) { act(() => void vi.advanceTimersByTime(0)); const socket = Socket.current; act(() => { socket.acceptConnection(); socket.initialize(snapshots); }); return socket; }
it("uses one PiClient, atomic ready state and disposal on unmount", () => {
  const start = vi.spyOn(PiClient.prototype, "start"); const dispose = vi.spyOn(PiClient.prototype, "dispose"); const { result, unmount } = renderHook(() => usePiChat());
  act(() => void vi.advanceTimersByTime(0)); const socket = Socket.current; act(() => socket.acceptConnection()); expect(result.current.app.connection).not.toBe("open");
  act(() => socket.initialize()); expect(result.current.app.connection).toBe("open"); expect(Object.isFrozen(result.current.app.sessions.s?.messages)).toBe(true);
  expect(start).toHaveBeenCalledOnce(); unmount(); expect(dispose).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(0);
});
it("uses SDK deadlines instead of keeping folder waits indefinitely", async () => {
  const { result } = renderHook(() => useAppController(), { wrapper: AppControllerProvider }); connect([]); const pending = createFolderClient(result.current.request).browseDirectories({ path: "/p" }); const rejected = expect(pending).rejects.toMatchObject({ code: "timeout", outcome: "unknown" }); await act(async () => vi.advanceTimersByTime(10_000)); await rejected;
});
it("reports request timeouts and long main-thread stalls to the server log endpoint", async () => {
  const endpoint = FakeDiagnosticsEndpoint.install(); const mainThread = FakeMainThread.install();
  const { result } = renderHook(() => useAppController(), { wrapper: AppControllerProvider }); connect([]);

  await timeOut(createFolderClient(result.current.request).browseDirectories({ path: "/private/path" }));
  act(() => { mainThread.stall(400); mainThread.stall(1_200); });
  await act(async () => vi.advanceTimersByTime(5_000));

  expect(endpoint.urls()).toEqual([expect.stringMatching(/^http:\/\/[^/]+\/diagnostics$/)]);
  expect(endpoint.options()).toEqual([expect.objectContaining({ method: "POST", mode: "no-cors", keepalive: true })]);
  expect(endpoint.reports()).toEqual([[
    { kind: "requestTimeout", requestId: expect.any(String), method: "plugin.call", contractId: expect.any(String), pluginMethod: "browse", timeoutMs: 10_000, visibility: "visible" },
    { kind: "mainThreadStall", durationMs: 1_200, visibility: "visible" },
  ]]);
  expect(endpoint.rawBodies()).not.toContain("/private/path");
});
it("routes typed controls and rejects creation without leaking a navigation placeholder", async () => {
  const { result } = renderHook(() => usePiChat()); const socket = connect(); act(() => { result.current.prompt("hello", "background"); result.current.newSession("/new"); });
  expect(socket.requests.slice(1)).toMatchObject([{ method: "message.send", sessionId: "background", params: { message: "hello" } }, { method: "session.create", params: { projectPath: "/new" } }]);
  expect(result.current.app.openingTabs).toBe(1); await act(async () => socket.reject("permissionDenied", "Permission denied")); expect(result.current.app.openingTabs).toBe(0); expect(result.current.app.error).toBe("Permission denied");
});
it("rolls back optimistic open/close failures while offline", async () => {
  const { result } = renderHook(() => usePiChat()); await act(async () => result.current.openProject("/p")); expect(result.current.app.openingTabs).toBe(0); expect(result.current.app.error).toContain("Not connected");
  await act(async () => result.current.closeTab("s")); expect(result.current.app.closingSessionIds).toEqual([]);
});
it("restores a closing tab and focus when teardown fails", async () => {
  const { result } = renderHook(() => usePiChat()); const socket = connect(); act(() => result.current.focusTab("s")); act(() => result.current.closeTab("s")); expect(result.current.app.closingSessionIds).toEqual(["s"]);
  await act(async () => socket.reject("operationFailed", "Partial close; retry explicitly")); expect(result.current.app.closingSessionIds).toEqual([]); expect(result.current.app.activeSessionId).toBe("s"); expect(result.current.app.tabs).toHaveLength(1);
});
it("hides the active transcript while archive is pending and restores it on failure", async () => {
  const { result } = renderHook(() => usePiChat());
  const socket = connect([snapshotData({ sessionId: "s", sessionPath: "/saved.jsonl" })]);
  act(() => result.current.focusTab("s"));

  let pending!: Promise<void>;
  act(() => { pending = result.current.inbox.archive("/saved.jsonl"); });

  expect(result.current.app.viewClosed).toBe(true);
  expect(result.current.app.activeSessionId).toBe("");
  await act(async () => { socket.reject("operationFailed", "Archive failed"); await pending; });
  expect(result.current.app.activeSessionId).toBe("s");
  expect(result.current.inbox.error).toBe("Archive failed");
});

it("closes an empty idle runtime instead of retaining an empty Inbox session", async () => {
  const { result } = renderHook(() => usePiChat());
  const socket = connect();
  act(() => result.current.focusTab("s"));

  act(() => result.current.closeView());

  expect(socket.requests.at(-1)).toMatchObject({ method: "session.close", sessionId: "s" });
  await act(async () => {
    socket.deliver(coreEvent("session.closed", { reason: "requested" }, "s", 1));
    socket.reply({ state: "completed" });
  });
  expect(result.current.app.tabs).toEqual([]);
});

it("retains an otherwise empty runtime when a plugin reports an unsent draft", () => {
  const { result } = renderHook(() => usePiChat());
  const socket = connect();

  act(() => result.current.closeView({ preserveDraft: true }));

  expect(socket.requests).toHaveLength(1);
  expect(result.current.app.activeSessionId).toBe("");
  expect(result.current.app.tabs).toHaveLength(1);
});

it("closes a runtime containing only a bash command when closing its view", async () => {
  const { result } = renderHook(() => usePiChat());
  const socket = connect([snapshotData({ sessionId: "s", messages: [{ id: "b", role: "bash", bash: { command: "git push", output: "Done", status: "success", exitCode: 0, excludeFromContext: false, truncated: false } }] })]);
  act(() => result.current.focusTab("s"));

  act(() => result.current.closeView());

  expect(socket.requests.at(-1)).toMatchObject({ method: "session.close", sessionId: "s" });
  await act(async () => {
    socket.deliver(coreEvent("session.closed", { reason: "requested" }, "s", 1));
    socket.reply({ state: "completed" });
  });
  expect(result.current.app.tabs).toEqual([]);
});

it.each(["blocked", "nonempty"] as const)("only clears selection for a %s conversation", kind => {
  const { result } = renderHook(() => usePiChat());
  const socket = connect([snapshotData({ sessionId: "s", runtime: { status: "idle" }, prompts: kind === "blocked" ? [{ id: "p", title: "Answer", kind: "editor" }] : [], messages: kind === "nonempty" ? [{ id: "u", role: "user", text: "Hello" }] : [] })]);
  act(() => result.current.focusTab("s"));

  act(() => result.current.closeView());

  expect(socket.requests).toHaveLength(1);
  expect(result.current.app.activeSessionId).toBe("");
  expect(result.current.app.tabs).toHaveLength(1);
});

it("closes an empty running runtime when closing its view", () => {
  const { result } = renderHook(() => usePiChat());
  const socket = connect([snapshotData({ sessionId: "s", runtime: { status: "running" } })]);
  act(() => result.current.focusTab("s"));

  act(() => result.current.closeView());

  expect(socket.requests.at(-1)).toMatchObject({ method: "session.close", sessionId: "s" });
  expect(result.current.app.activeSessionId).toBe("");
});

it("keeps focus local and preserves it over reconnect with authoritative snapshots", () => {
  const { result } = renderHook(() => usePiChat()); const snapshots = [snapshotData({ sessionId: "a" }), snapshotData({ sessionId: "b" })]; const socket = connect(snapshots);
  act(() => result.current.focusTab("b")); expect(result.current.app.activeSessionId).toBe("b"); expect(socket.requests).toHaveLength(1);
  act(() => socket.close()); act(() => void vi.advanceTimersByTime(250)); const next = Socket.current; act(() => { next.acceptConnection(); next.initialize(snapshots); }); expect(result.current.app.activeSessionId).toBe("b");
});

it("keeps file requests stable, coalesced and independent of runtime errors", async () => {
  const { result } = renderHook(() => useAppController(), { wrapper: AppControllerProvider });
  const socket = connect([snapshotData({ sessionId: "s", runtime: { status: "running", lastError: "Model failed" } })]);
  const open = result.current.openFile;

  const pending = open("s", "report.pdf");

  expect(open("s", "report.pdf")).toBe(pending);
  expect(socket.requests.at(-1)).toMatchObject({
    method: "plugin.call",
    params: {
      contractId: "file-opening", contractVersion: 1, method: "open",
      input: { sessionId: "s", path: "report.pdf" },
    },
  });

  act(() => socket.deliver(coreEvent("message.delta", { runId: "r", delta: "token" }, "s", 1)));

  expect(result.current.openFile).toBe(open);

  const rejected = expect(pending).rejects.toMatchObject({ code: "notFound" });
  await act(async () => socket.reply({ value: { ok: false, error: { code: "notFound", message: "File not found" } } }));

  await rejected;
  expect(result.current.app.sessions.s?.error).toBeUndefined();
});

it("cancels file waits on confirmed close and never replays them after reconnect", async () => {
  const { result, unmount } = renderHook(() => useAppController(), { wrapper: AppControllerProvider });
  const socket = connect();
  const first = result.current.openFile("s", "report.pdf");
  const cancelled = expect(first).rejects.toMatchObject({ code: "cancelled", outcome: "unknown" });

  act(() => result.current.closeTab("s"));
  await act(async () => {
    socket.deliver(coreEvent("session.closed", { reason: "requested" }, "s", 1));
    socket.reply({ state: "completed" });
  });

  await cancelled;

  const second = result.current.openFile("other", "report.pdf");
  const disconnected = expect(second).rejects.toMatchObject({ code: "disconnected", outcome: "unknown" });
  await act(async () => socket.close());

  await disconnected;

  act(() => void vi.advanceTimersByTime(250));
  const next = Socket.current;
  act(() => { next.acceptConnection(); next.initialize([]); });

  expect(next.requests.map(request => request.method)).toEqual(["server.initialize"]);

  const third = result.current.openFile("other", "report.pdf");
  const disposed = expect(third).rejects.toMatchObject({ code: "disposed", outcome: "unknown" });
  await act(async () => unmount());

  await disposed;
});
it("releases completed file waits and never falls back when a plugin is unavailable", async () => {
  const { result } = renderHook(() => useAppController(), { wrapper: AppControllerProvider });
  const socket = connect();
  const pending = result.current.openFile("s", "report.pdf");
  await act(async () => socket.reply({ value: { ok: true } }));
  await expect(pending).resolves.toBeUndefined();

  const retry = result.current.openFile("s", "report.pdf");
  expect(retry).not.toBe(pending);
  const rejected = expect(retry).rejects.toMatchObject({ code: "contractUnavailable" });
  await act(async () => socket.reject("contractUnavailable", "Contract is not exposed."));
  await rejected;
  expect(socket.requests.slice(1).map(request => request.method)).toEqual(["plugin.call", "plugin.call"]);
});

it("times out file plugin waits without retrying OS side effects", async () => {
  const { result } = renderHook(() => useAppController(), { wrapper: AppControllerProvider });
  const socket = connect();
  const pending = result.current.openFile("s", "report.pdf");
  const rejected = expect(pending).rejects.toMatchObject({ code: "timeout", outcome: "unknown" });

  await act(async () => vi.advanceTimersByTime(10_000));

  await rejected;
  expect(socket.requests.slice(1).map(request => request.method)).toEqual(["plugin.call"]);
});

it("does not show runtime failure metadata as a dismissible composer popup", () => {
  Object.defineProperty(document, "fonts", { configurable: true, value: { addEventListener: vi.fn(), removeEventListener: vi.fn() } });
  render(<MantineProvider><AppControllerProvider><SessionActionsProvider><ComposerContainer widgetsDocked={false} onHeightChange={() => {}} /></SessionActionsProvider></AppControllerProvider></MantineProvider>);
  connect([snapshotData({ sessionId: "s", runtime: { status: "idle", lastError: "Model request failed" } })]);
  expect(screen.queryByRole("alert")).toBeNull();
});
it("correlates completion and folder requests and rejects them on disconnect", async () => {
  const { result } = renderHook(() => useAppController(), { wrapper: AppControllerProvider }); const socket = connect(); const completion = result.current.completeCommandArguments("s", "deploy", "st"); const completionId = socket.requests.at(-1)!.requestId;
  const browse = createFolderClient(result.current.request).browseDirectories({ path: "~" }); expect(socket.requests.at(-1)).toMatchObject({ method: "plugin.call", params: { contractId: "folder-opening", method: "browse", input: { path: "~" } } }); await act(async () => { socket.reply({ value: { ok: true, listing: { path: "/home", entries: [], breadcrumbs: [] } } }); socket.reply({ items: [{ value: "staging", label: "Staging" }] }, completionId); });
  await expect(completion).resolves.toMatchObject([{ value: "staging" }]); await expect(browse).resolves.toMatchObject({ path: "/home" });
  const pending = createFolderClient(result.current.request).browseDirectories({ path: "/" }); const rejected = expect(pending).rejects.toMatchObject({ code: "disconnected" }); await act(async () => socket.close()); await rejected;
});
it("propagates folder browsing failures and cancellation without falling back", async () => {
  const { result } = renderHook(() => useAppController(), { wrapper: AppControllerProvider });
  const socket = connect([]);
  const failed = createFolderClient(result.current.request).browseDirectories({ path: "/missing" });
  const rejected = expect(failed).rejects.toMatchObject({ code: "notFound", message: "Folder not found" });

  await act(async () => socket.reply({ value: { ok: false, error: { code: "notFound", message: "Folder not found" } } }));
  await rejected;
  const abort = new AbortController();
  const pending = createFolderClient(result.current.request).browseDirectories({ path: "/" }, abort.signal);
  const cancelled = expect(pending).rejects.toMatchObject({ code: "cancelled" });
  act(() => abort.abort());
  await cancelled;
  expect(socket.requests.slice(1).map(request => request.method)).toEqual(["plugin.call", "plugin.call"]);
});

it("does not let a disconnected socket's late close cancel replacement requests", async () => {
  const { result } = renderHook(() => useAppController(), { wrapper: AppControllerProvider });
  const old = connect();
  act(() => old.close());
  await act(async () => { await vi.advanceTimersByTimeAsync(250); });
  const next = connect();
  const pending = createFolderClient(result.current.request).browseDirectories({ path: "/" });

  await act(async () => {
    old.dispatchEvent(new CloseEvent("close", { code: 1006 }));
    next.reply({ value: { ok: true, listing: { path: "/new", entries: [], breadcrumbs: [] } } });
  });

  await expect(pending).resolves.toMatchObject({ path: "/new" });
});
it("selects project history in the app, not through a wire-level continuation method", () => {
  const { result } = renderHook(() => usePiChat()); const socket = connect([]);
  act(() => socket.deliver({ version: 2, type: "event", serverInstanceId: "process", event: "project.list.changed", data: { revision: 1, catalogue: { projects: [{ path: "/p", displayPath: "/p", name: "p", exists: true, modified: 1, sessionCount: 1, sessions: [{ path: "/history.jsonl", id: "saved-id", title: "Saved", nameSource: "manual", modified: 1, created: 0, messageCount: 1 }] }] } } }));
  act(() => result.current.openProject("/p")); expect(socket.requests.at(-1)).toMatchObject({ method: "session.open", params: { sessionPath: "/history.jsonl" } });
});
it("never opens a half-handshake during StrictMode probe mounting", () => {
  renderHook(() => usePiChat(), { wrapper: StrictMode }); act(() => void vi.advanceTimersByTime(0)); expect(Socket.instances).toHaveLength(1); expect(Socket.instances.every(socket => !socket.closedWhileConnecting)).toBe(true);
});
it("retries failed connections with backoff until initialization succeeds", () => {
  const { result } = renderHook(() => usePiChat()); act(() => void vi.advanceTimersByTime(0)); act(() => Socket.current.refuseConnection()); act(() => void vi.advanceTimersByTime(250)); act(() => Socket.current.refuseConnection());
  act(() => void vi.advanceTimersByTime(499)); expect(Socket.instances).toHaveLength(2); act(() => void vi.advanceTimersByTime(1)); act(() => { Socket.current.acceptConnection(); Socket.current.initialize(); }); expect(result.current.app.connection).toBe("open");
});
it("forwards the browser query string to the explicit SDK endpoint", () => {
  window.history.replaceState(null, "", "/?invite=demo"); renderHook(() => usePiChat()); act(() => void vi.advanceTimersByTime(0)); expect(Socket.current.url).toBe("ws://localhost:3000/ws?invite=demo");
});
it("restores a saved endpoint without appending the page query or hot switching", () => {
  window.history.replaceState(null, "", "/?invite=page");
  localStorage.setItem("pi-chat:serverEndpoint", "ws://other:8788/ws?profile=saved");
  const { result, rerender } = renderHook(() => usePiChat());
  act(() => void vi.advanceTimersByTime(0));
  expect(Socket.current.url).toBe("ws://other:8788/ws?profile=saved");
  expect(result.current.serverEndpoint.endpoint).toBe(Socket.current.url);
  localStorage.setItem("pi-chat:serverEndpoint", "ws://changed/ws");
  rerender();
  expect(Socket.instances).toHaveLength(1);
  expect(result.current.serverEndpoint.endpoint).toBe("ws://other:8788/ws?profile=saved");
});
it("ignores invalid persisted endpoints without crashing initialization", () => {
  localStorage.setItem("pi-chat:serverEndpoint", "invalid secret");
  const { result } = renderHook(() => usePiChat());
  connect();
  expect(Socket.current.url).toBe("ws://localhost:3000/ws");
  expect(result.current.serverEndpoint.warning).toBeTruthy();
  expect(result.current.app.connection).toBe("open");
});
it("reconnects after close code 4001 without a take-control workflow", () => {
  const { result } = renderHook(() => usePiChat());
  const socket = connect();

  act(() => socket.close(4001));

  expect(result.current.app.connection).toBe("connecting");
  act(() => void vi.advanceTimersByTime(250));
  expect(Socket.instances).toHaveLength(2);
});
it("logs physical close details while the SDK owns reconnect", () => {
  const log = vi.spyOn(console, "info").mockImplementation(() => {}); const { result } = renderHook(() => usePiChat()); const socket = connect(); act(() => socket.close(1006, "abnormal closure", false));
  expect(log).toHaveBeenCalledWith("[pi-chat] websocket.close", expect.objectContaining({ code: 1006, reason: "abnormal closure", wasClean: false, timestamp: expect.any(String) })); expect(result.current.app.connection).toBe("connecting");
});
