// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { StrictMode, type ReactNode } from "react";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import type { KaneoMapping, KaneoResult, KaneoStatusChange, KaneoTask } from "../../../contract.js";
import { KaneoProvider, useKaneo } from "../KaneoProvider.js";

const mapping: KaneoMapping = { workspaceId: "workspace", workspaceName: "Personal", projectId: "project", projectName: "Pi Chat" };
const task: KaneoTask = { id: "42", ticketId: "PIC-42", title: "Browse tasks", status: "In progress", statusId: "in-progress", assignee: "Manuel", parentId: null };
function ok<T>(value: T): KaneoResult<T> { return { ok: true, value }; }
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
const api = {
  context: vi.fn(), tasks: vi.fn(), detail: vi.fn(), workspaces: vi.fn(), projects: vi.fn(), "save-mapping": vi.fn(), "change-status": vi.fn(),
};
let host: PluginUIHost;
beforeEach(() => {
  vi.resetAllMocks();
  api.context.mockResolvedValue(ok({ repository: "repo", mapping }));
  api.tasks.mockResolvedValue(ok({ mapping, tasks: [task], statuses: [] }));
  api.workspaces.mockResolvedValue(ok([{ id: "workspace", name: "Personal" }]));
  api.projects.mockResolvedValue(ok([{ id: "project", name: "Pi Chat" }, { id: "other", name: "Other" }]));
  host = {
    activeSessionId: "one", sessions: [], connected: true,
    request: vi.fn(async invoke => invoke({ plugin: () => api } as never)),
    createSession: vi.fn(), focusSession: vi.fn(), focusComposer: vi.fn(), openQuickSwitcher: vi.fn(),
    useOverlayFocus: () => ({ returnFocus: false, onExitTransitionEnd() {} }),
  };
});
afterEach(cleanup);
function setup() {
  return renderHook(useKaneo, { wrapper: ({ children }: { children: ReactNode }) => <StrictMode><KaneoProvider host={host}>{children}</KaneoProvider></StrictMode> });
}

test("refresh clears details immediately, rejects old list completions, and preserves mapping on failure", async () => {
  const view = setup();
  await waitFor(() => expect(view.result.current.tasks).toEqual([task]));
  expect(api.context).toHaveBeenLastCalledWith({ sessionId: "one", fresh: false });
  expect(api.tasks).toHaveBeenLastCalledWith({ sessionId: "one", fresh: false });
  api.detail.mockResolvedValue(ok({ ...task, description: "Criteria", comments: [] }));
  await act(async () => { await view.result.current.selectTask(task.id); });
  const old = deferred<KaneoResult<{ mapping: KaneoMapping; tasks: KaneoTask[] }>>();
  api.tasks.mockReturnValueOnce(old.promise);
  act(() => { void view.result.current.refresh(); });
  expect(view.result.current.detail).toBeNull();
  expect(view.result.current.tasks).toEqual([]);
  await waitFor(() => expect(api.tasks).toHaveBeenCalledTimes(2));
  expect(api.context).toHaveBeenLastCalledWith({ sessionId: "one", fresh: true });
  expect(api.tasks).toHaveBeenLastCalledWith({ sessionId: "one", fresh: true });
  api.tasks.mockResolvedValueOnce({ ok: false, error: { code: "unauthorized", message: "Check server API key" } });
  await act(async () => { await view.result.current.refresh(); });
  await act(async () => { old.resolve(ok({ mapping, tasks: [task] })); });
  expect(view.result.current.tasks).toEqual([]);
  expect(view.result.current.mapping).toEqual(mapping);
  expect(view.result.current.readError?.code).toBe("unauthorized");
  act(() => view.result.current.openSettings());
  await waitFor(() => expect(view.result.current.workspaces).toHaveLength(1));
  expect(view.result.current.workspaceId).toBe(mapping.workspaceId);
  expect(view.result.current.projectId).toBe(mapping.projectId);
});

test("failed save retains dialog inputs and old mapping; only success closes and reloads", async () => {
  const view = setup();
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  act(() => view.result.current.openSettings());
  await waitFor(() => expect(view.result.current.projects).toHaveLength(2));
  act(() => view.result.current.setProjectId("other"));
  api["save-mapping"].mockResolvedValueOnce({ ok: false, error: { code: "unavailable", message: "Retry save" } });
  await act(async () => { await view.result.current.save(); });
  expect(view.result.current.dialog).toBe(true);
  expect(view.result.current.projectId).toBe("other");
  expect(view.result.current.mapping).toEqual(mapping);
  expect(view.result.current.saving).toBe(false);
  const changed = { ...mapping, projectId: "other", projectName: "Other" };
  api["save-mapping"].mockResolvedValueOnce(ok(changed));
  api.tasks.mockResolvedValueOnce(ok({ mapping: changed, tasks: [], statuses: [] }));
  await act(async () => { await view.result.current.save(); });
  expect(view.result.current.dialog).toBe(false);
  expect(view.result.current.mapping).toEqual(changed);
  expect(view.result.current.tasks).toEqual([]);
});

test("cannot dismiss a saving dialog and reconciles the committed mapping before closing", async () => {
  const view = setup();
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  act(() => view.result.current.openSettings());
  await waitFor(() => expect(view.result.current.projects).toHaveLength(2));
  act(() => view.result.current.setProjectId("other"));
  const pending = deferred<KaneoResult<KaneoMapping>>();
  api["save-mapping"].mockReturnValueOnce(pending.promise);
  act(() => { void view.result.current.save(); });

  act(() => view.result.current.closeSettings());
  expect(view.result.current.dialog).toBe(true);
  expect(view.result.current.saving).toBe(true);
  const changed = { ...mapping, projectId: "other", projectName: "Other" };
  api.tasks.mockResolvedValueOnce(ok({ mapping: changed, tasks: [], statuses: [] }));
  await act(async () => { pending.resolve(ok(changed)); });

  expect(view.result.current.dialog).toBe(false);
  expect(view.result.current.mapping).toEqual(changed);
  expect(view.result.current.tasks).toEqual([]);
});

test("switching sessions immediately replaces state and a previous pending save cannot rewrite it", async () => {
  const view = setup();
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  act(() => view.result.current.openSettings());
  await waitFor(() => expect(view.result.current.projects).toHaveLength(2));
  const pending = deferred<KaneoResult<KaneoMapping>>();
  api["save-mapping"].mockReturnValueOnce(pending.promise);
  act(() => { void view.result.current.save(); });
  const next = deferred<KaneoResult<{ repository: string; mapping: null }>>();
  api.context.mockImplementation(({ sessionId }: { sessionId: string }) => sessionId === "two" ? next.promise : Promise.resolve(ok({ repository: "repo", mapping })));
  host = { ...host, activeSessionId: "two" };
  view.rerender();
  expect(view.result.current.mapping).toBeNull();
  expect(view.result.current.tasks).toEqual([]);
  expect(view.result.current.dialog).toBe(false);
  await act(async () => { pending.resolve(ok(mapping)); next.resolve(ok({ repository: "second", mapping: null })); });
  expect(view.result.current.repository).toBe("second");
  expect(view.result.current.mapping).toBeNull();
  expect(view.result.current.tasks).toEqual([]);
});

test("late status writes do not leak across sessions", async () => {
  const view = setup();
  await waitFor(() => expect(view.result.current.tasks).toEqual([task]));
  const pending = deferred<KaneoResult<KaneoStatusChange>>();
  api["change-status"].mockReturnValueOnce(pending.promise);
  act(() => { void view.result.current.changeStatus(task, "done"); });
  expect(view.result.current.changingTaskId).toBe(task.id);

  host = { ...host, activeSessionId: "two" };
  view.rerender();
  await waitFor(() => expect(view.result.current.tasks).toEqual([task]));
  await act(async () => { pending.resolve(ok({ status: "Done", statusId: "done" })); });

  expect(view.result.current.tasks).toEqual([task]);
  expect(view.result.current.changingTaskId).toBeNull();
});

test("project selection ignores responses for the old workspace", async () => {
  const view = setup();
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  act(() => view.result.current.openSettings());
  await waitFor(() => expect(view.result.current.projects).toHaveLength(2));
  const old = deferred<KaneoResult<{ id: string; name: string }[]>>();
  api.projects.mockReturnValueOnce(old.promise);
  act(() => view.result.current.changeWorkspace("old"));
  api.projects.mockResolvedValueOnce(ok([{ id: "new-project", name: "New" }]));
  act(() => view.result.current.changeWorkspace("new"));
  await waitFor(() => expect(view.result.current.projects).toEqual([{ id: "new-project", name: "New" }]));
  await act(async () => { old.resolve(ok([{ id: "stale", name: "Stale" }])); });
  expect(view.result.current.workspaceId).toBe("new");
  expect(view.result.current.projectId).toBeNull();
  expect(view.result.current.projects).toEqual([{ id: "new-project", name: "New" }]);
});
