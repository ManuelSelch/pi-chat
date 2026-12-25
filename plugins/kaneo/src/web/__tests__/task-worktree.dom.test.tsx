// @vitest-environment jsdom
import "./setup.js";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import type { PiClient } from "@manuelselch/pi-sdk";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { afterEach, expect, test, vi } from "vitest";
import type { KaneoTaskDetail, KaneoWorktree } from "../../contract.js";
import { TaskWorktree } from "../containers/TaskWorktree.js";

afterEach(cleanup);
const task: KaneoTaskDetail = {
  id: "t1", ticketId: "PIC-42", title: "Retain session drafts", description: "Keep the input editable.", comments: [], status: "Todo", statusId: "todo", assignee: null, parentId: null,
};

test("starts a task in the mapped repo, seeds an unsent draft and reopens its linked checkout", async () => {
  let link: KaneoWorktree | null = null;
  const add = vi.fn(async () => ({ ok: true, value: { projectPath: "/linked" } }));
  const status = vi.fn();
  const api = {
    "launch-context": async () => ({ ok: true, value: { repositoryPath: "/repo", repositoryName: "repo", defaultBase: "refs/heads/main", local: ["refs/heads/main"], remote: ["refs/remotes/origin/release"] } }),
    "add-checkout": add,
    "worktree-link": async () => ({ ok: true, value: link }),
    "save-worktree-link": async ({ checkout }: { checkout: KaneoWorktree }) => { link = checkout; return { ok: true, value: checkout }; },
    "change-status": status,
  };
  const client = {
    plugin: () => api,
    getState: () => ({ plugins: { plugins: [{ id: "worktrees", status: "active" }] }, inventory: [{ sessionId: "new", projectPath: "/linked", status: "idle" }], catalogue: { projects: [] } }),
  } as unknown as PiClient;
  const host: PluginUIHost = {
    connected: true, activeSessionId: "source", projectPath: "/repo", sessions: [{ sessionId: "new", status: "idle" }],
    request: invoke => invoke(client), createSession: vi.fn(async () => "new"), focusSession: vi.fn(), seedSessionDraft: vi.fn(), focusComposer: vi.fn(), openQuickSwitcher: vi.fn(),
    useOverlayFocus: () => ({ returnFocus: false, onExitTransitionEnd: vi.fn() }),
  };
  render(<MantineProvider><TaskWorktree host={host} task={task} sessionId="source" projectId="p"/></MantineProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "Start work" }));
  expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Branch name" }).value).toBe("pic-42-retain-session-drafts");
  fireEvent.click(await screen.findByRole("button", { name: /Base branch/ }));
  const search = screen.getByRole("combobox", { name: "Search branches" });
  fireEvent.change(search, { target: { value: "release" } });
  fireEvent.keyDown(search, { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Create & open" }));
  await waitFor(() => expect(host.seedSessionDraft).toHaveBeenCalledWith("new", "Work on PIC-42: Retain session drafts\n\nKeep the input editable."));
  expect(add).toHaveBeenCalledWith({ projectPath: "/repo", branch: "pic-42-retain-session-drafts", base: "refs/remotes/origin/release" });
  expect(host.createSession).toHaveBeenCalledExactlyOnceWith("/linked");
  expect(status).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: "Open worktree" }));
  await waitFor(() => expect(host.focusSession).toHaveBeenCalledExactlyOnceWith("new"));
  expect(add).toHaveBeenCalledTimes(1);
});
