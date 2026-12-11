import { expect, it, vi } from "vitest";
import { buildSessionActions, type SessionActionState } from "../utils/session-actions.js";

function setup(overrides: Partial<SessionActionState> = {}) {
  let state: SessionActionState = { sessionId: "one", projectPath: "/repo", sessionPath: "/sessions/one", connected: true, busy: false, ...overrides };
  const operations = { newSession: vi.fn(), closeSession: vi.fn(), parkSession: vi.fn(), archiveSession: vi.fn(), openFolder: vi.fn(), openSettings: vi.fn() };
  const actions = buildSessionActions(state, operations, () => state, [{ id: "folder-opening.open", name: "Open folder…", description: "Choose a folder", run: operations.openFolder }]);
  return { actions, operations, update: (changes: Partial<SessionActionState>) => { state = { ...state, ...changes }; } };
}
it("defines the stable session actions and invokes existing operations", () => {
  const { actions, operations } = setup();
  expect(actions.map(action => action.id)).toEqual(["new-session", "close-session", "later-session", "archive-session", "folder-opening.open", "settings"]);
  for (const action of actions) action.run();
  expect(operations.newSession).toHaveBeenCalledWith("/repo");
  expect(operations.closeSession).toHaveBeenCalledWith("one");
  expect(operations.archiveSession).toHaveBeenCalledWith("one", "/sessions/one");
  expect(operations.openFolder).toHaveBeenCalledOnce();
  expect(operations.openSettings).toHaveBeenCalledOnce();
});
it("only offers New session and UI actions on Home", () => {
  const { actions, operations } = setup({ sessionId: "", sessionPath: undefined });
  expect(actions.map(action => action.id)).toEqual(["new-session", "folder-opening.open", "settings"]);
  actions[0]!.run();
  expect(operations.newSession).toHaveBeenCalledWith(undefined);
});
it("labels the three Inbox-mode actions Close Session, Later and Archive Session", () => {
  const { actions } = setup({});
  expect(actions.map(action => action.id)).toEqual(["new-session", "close-session", "later-session", "archive-session", "folder-opening.open", "settings"]);
  expect(actions.find(action => action.id === "close-session")!.name).toBe("Close Session");
  expect(actions.find(action => action.id === "later-session")!.name).toBe("Later");
  expect(actions.find(action => action.id === "archive-session")!.name).toBe("Archive Session");
});
it("routes close and Later through separate operations", () => {
  const { actions, operations } = setup({});
  actions.find(action => action.id === "close-session")!.run();
  actions.find(action => action.id === "later-session")!.run();
  expect(operations.closeSession).toHaveBeenCalledWith("one");
  expect(operations.parkSession).toHaveBeenCalledWith("one");
});
it("keeps Later and Archive listed but disabled while busy or unsaved", () => {
  const running = setup({ busy: true }).actions;
  expect(running.find(action => action.id === "later-session")!.disabled).toBe(true);
  expect(running.find(action => action.id === "archive-session")!.disabled).toBe(true);
  expect(running.find(action => action.id === "close-session")!.disabled).toBeUndefined();
  const unsaved = setup({ sessionPath: undefined }).actions;
  expect(unsaved.find(action => action.id === "later-session")!.disabled).toBe(true);
  expect(unsaved.find(action => action.id === "archive-session")!.disabled).toBe(true);
});
it("guards stale session targets and live busy/connection changes", () => {
  const { actions, operations, update } = setup({});
  update({ sessionId: "two" });
  for (const action of actions.filter(action => ["new-session", "close-session", "later-session", "archive-session"].includes(action.id))) action.run();
  expect(operations.newSession).not.toHaveBeenCalled();
  expect(operations.closeSession).not.toHaveBeenCalled();
  expect(operations.parkSession).not.toHaveBeenCalled();
  expect(operations.archiveSession).not.toHaveBeenCalled();
  update({ sessionId: "one", busy: true });
  actions.find(action => action.id === "archive-session")!.run();
  expect(operations.archiveSession).not.toHaveBeenCalled();
  update({ connected: false });
  for (const action of actions.filter(action => ["close-session", "later-session"].includes(action.id))) action.run();
  expect(operations.closeSession).not.toHaveBeenCalled();
  expect(operations.parkSession).not.toHaveBeenCalled();
});
it("hides server mutations while disconnected", () => {
  expect(setup({ connected: false }).actions.map(action => action.id)).toEqual(["folder-opening.open", "settings"]);
});

it("retains native New session execution while merging contributed context without a duplicate", () => {
  const state: SessionActionState = { sessionId: "one", connected: true, busy: false };
  const operations = { newSession: vi.fn(), closeSession: vi.fn(), parkSession: vi.fn(), archiveSession: vi.fn(), openSettings: vi.fn() };
  const run = vi.fn();
  const contributed = { id: "example.new", name: "New session", description: "Contextual creation", context: { repository: "repo", branch: "topic" }, keywords: ["workspace"], run };
  const enabled = buildSessionActions(state, operations, () => state, [contributed]).filter(action => action.name === "New session");
  expect(enabled).toHaveLength(1);
  enabled[0]!.run();
  expect(run).not.toHaveBeenCalled();
  expect(enabled[0]!.context).toEqual({ repository: "repo", branch: "topic" });
  expect(enabled[0]!.keywords).toEqual(["workspace"]);
  expect(operations.newSession).toHaveBeenCalledOnce();

  const home = { ...state, sessionId: "" };
  const native = buildSessionActions(home, operations, () => home, [{ ...contributed, disabled: true }]).filter(action => action.name === "New session");
  expect(native).toHaveLength(1);
  expect(native[0]!.disabled).not.toBe(true);
  native[0]!.run();
  expect(operations.newSession).toHaveBeenCalledWith(undefined);
});
