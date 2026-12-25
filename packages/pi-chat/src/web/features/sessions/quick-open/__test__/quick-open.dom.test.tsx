// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { buildSessionActions } from "../../actions/utils/session-actions.js";
import { QuickOpen } from "../components/QuickOpen.js";
import type { ProjectCatalogue } from "../../../../../shared/protocol.js";
import type { Tab } from "../../../../types/view-types.js";

afterEach(cleanup);

it("preserves scope, query and keyboard selection only when returning from Settings", () => {
  const handlers = { onClose: vi.fn(), onOpenSession: vi.fn(), onFocusSession: vi.fn(), onOpenProject: vi.fn(), onNewSession: vi.fn() };
  const actions = [
    { id: "first", name: "First action", description: "", run: vi.fn() },
    { id: "settings", name: "Settings", description: "Preferences and server", run: vi.fn() },
  ];
  function palette(opened: boolean, resume = false) {
    return <MantineProvider><QuickOpen opened={opened} resume={resume} catalogue={{ projects: [] }} tabs={[]} actions={actions} {...handlers} /></MantineProvider>;
  }
  const { rerender } = render(palette(true));
  const search = screen.getByRole("textbox");
  fireEvent.change(search, { target: { value: "/" } });
  fireEvent.keyDown(search, { key: "ArrowDown" });
  expect(screen.getByRole("option", { name: /Action: Settings/ }).getAttribute("aria-selected")).toBe("true");

  rerender(palette(false));
  rerender(palette(true, true));

  expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("/");
  expect(screen.getByRole("button", { name: "/ Actions" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("option", { name: /Action: Settings/ }).getAttribute("aria-selected")).toBe("true");

  rerender(palette(false));
  rerender(palette(true));

  expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("");
});

it("shows action targets without cluttering results with searchable descriptions or badges", () => {
  const run = vi.fn();
  render(<MantineProvider><QuickOpen opened initialQuery="/publish" catalogue={{ projects: [] }} tabs={[]}
    actions={[
      { id: "settings", name: "Settings", description: "Preferences and server", run: vi.fn() },
      { id: "push", name: "Push", description: "Publish this checkout", context: { repository: "pi-chat", branch: "feature/search", detail: "Ready" }, run },
    ]}
    onClose={vi.fn()} onOpenSession={vi.fn()} onFocusSession={vi.fn()} onOpenProject={vi.fn()} onNewSession={vi.fn()} /></MantineProvider>);

  const action = screen.getByRole("option", { name: "Action: Push, pi-chat, feature/search" });
  expect(within(action).getByText("pi-chat")).toBeTruthy();
  expect(within(action).getByText("feature/search")).toBeTruthy();
  expect(within(action).queryByText("Ready")).toBeNull();
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
  expect(run).toHaveBeenCalledOnce();

  fireEvent.change(screen.getByRole("textbox"), { target: { value: "/preferences" } });
  expect(screen.getByRole("option", { name: "Action: Settings" }).textContent).toBe("Settings");
});

it("finds worktree actions by checkout context without rendering that context", () => {
  const run = vi.fn();
  const action = { id: "worktrees.push", name: "Push branch", description: "Publish this checkout", context: { repository: "pi-chat", branch: "feature/search", searchOnly: true }, run };
  render(<MantineProvider><QuickOpen opened initialQuery="/feature/search" catalogue={{ projects: [] }} tabs={[]}
    actions={[action, { ...action, id: "worktrees.remove", name: "Remove worktree", disabled: true }]}
    onClose={vi.fn()} onOpenSession={vi.fn()} onFocusSession={vi.fn()} onOpenProject={vi.fn()} onNewSession={vi.fn()} /></MantineProvider>);
  const result = screen.getByRole("option", { name: /^Action: Push branch$/ });
  expect(result.textContent).toBe("Push branch");
  expect(result.querySelectorAll("svg")).toHaveLength(1);
  expect(screen.getByRole("option", { name: /^Action: Remove worktree$/ }).hasAttribute("disabled")).toBe(true);
});

it("hands a worktree search to the follow-up launcher without requiring a session", () => {
  const launch = vi.fn();
  const close = vi.fn();
  const legacy = vi.fn();
  render(<MantineProvider><QuickOpen opened initialQuery="/worktree" catalogue={{ projects: [] }} tabs={[]}
    actions={[{ id: "worktrees.create", name: "New worktree", description: "", alias: "worktree", run: legacy, runFromSearch: launch }]}
    onClose={close} onOpenSession={vi.fn()} onFocusSession={vi.fn()} onOpenProject={vi.fn()} onNewSession={vi.fn()} /></MantineProvider>);
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
  expect(launch).toHaveBeenCalledWith("/worktree");
  expect(close).toHaveBeenCalledOnce();
  expect(legacy).not.toHaveBeenCalled();
});

it("keeps Tab on categories and uses Enter for the branch argument", async () => {
  const submit = vi.fn(async (_branch: string) => {});
  const legacy = vi.fn();
  const close = vi.fn();
  render(<MantineProvider><QuickOpen opened catalogue={{ projects: [] }} tabs={[]}
    actions={[{ id: "worktree", name: "New worktree", description: "", alias: "worktree", argument: { label: "branch", submit }, run: legacy }]}
    onClose={close} onOpenSession={vi.fn()} onFocusSession={vi.fn()} onOpenProject={vi.fn()} onNewSession={vi.fn()} /></MantineProvider>);
  const input = screen.getByRole<HTMLInputElement>("textbox");
  fireEvent.keyDown(input, { key: "Tab" });
  expect(screen.getByRole("button", { name: "# Folders" }).getAttribute("aria-pressed")).toBe("true");

  fireEvent.change(input, { target: { value: "/worktree" } });
  expect(screen.getByRole("option", { name: /New worktree/ })).toBeTruthy();
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input.value).toBe("/worktree ");
  fireEvent.keyDown(input, { key: "Tab" });
  expect(screen.getByRole("button", { name: "All" }).getAttribute("aria-pressed")).toBe("true");
  expect(input.value).toBe("worktree");
  expect(submit).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: "/worktree feat/launcher" } });
  fireEvent.keyDown(input, { key: "Enter" });

  await waitFor(() => expect(close).toHaveBeenCalled());
  expect(submit).toHaveBeenCalledWith("feat/launcher");
  expect(legacy).not.toHaveBeenCalled();
});

it.each(["Enter", "click"])("runs a terminal Pi argument selected with %s", async (activation) => {
  const runPiCommand = vi.fn();
  const close = vi.fn();
  const complete = vi.fn(async (_session: string, _command: string, prefix: string) =>
    ["project", "global", "session"].filter(value => value.startsWith(prefix)).map(value => ({ value, label: value })));
  render(<MantineProvider><QuickOpen opened initialQuery="/guides gl" catalogue={{ projects: [] }} tabs={[]} sessionId="source"
    piCommands={[{ name: "guides", source: "extension", argumentHint: "<arguments>" }]} completeArguments={complete} runPiCommand={runPiCommand}
    onClose={close} onOpenSession={vi.fn()} onFocusSession={vi.fn()} onOpenProject={vi.fn()} onNewSession={vi.fn()} /></MantineProvider>);
  const option = await screen.findByRole("option", { name: "global" });
  expect(runPiCommand).not.toHaveBeenCalled();
  if (activation === "click") fireEvent.click(option);
  else fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });

  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(complete).toHaveBeenCalledWith("source", "guides", "global ", expect.any(AbortSignal));
  expect(runPiCommand).toHaveBeenCalledExactlyOnceWith("/guides global", "source");
});

it("keeps completing when a Pi argument has follow-up suggestions", async () => {
  const runPiCommand = vi.fn();
  const close = vi.fn();
  const complete = vi.fn(async (_session: string, _command: string, prefix: string) => {
    const values = prefix.startsWith("run ") ? ["run all", "run unit"] : ["run", "status"];
    return values.filter(value => value.startsWith(prefix)).map(value => ({ value, label: value }));
  });
  render(<MantineProvider><QuickOpen opened initialQuery="/pipeline ru" catalogue={{ projects: [] }} tabs={[]} sessionId="source"
    piCommands={[{ name: "pipeline", source: "extension", argumentHint: "<arguments>" }]} completeArguments={complete} runPiCommand={runPiCommand}
    onClose={close} onOpenSession={vi.fn()} onFocusSession={vi.fn()} onOpenProject={vi.fn()} onNewSession={vi.fn()} /></MantineProvider>);
  await screen.findByRole("option", { name: "run" });
  const input = screen.getByRole<HTMLInputElement>("textbox");
  fireEvent.keyDown(input, { key: "Enter" });

  await waitFor(() => expect(input.value).toBe("/pipeline run "));
  const unit = await screen.findByRole("option", { name: "run unit" });
  expect(runPiCommand).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  fireEvent.click(unit);
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(runPiCommand).toHaveBeenCalledExactlyOnceWith("/pipeline run unit", "source");
});

it.each(["repeats the suggestion", "fails"])("keeps Run available when the continuation check %s", async (outcome) => {
  const runPiCommand = vi.fn();
  const complete = vi.fn(async (_session: string, _command: string, prefix: string, _signal?: AbortSignal) => {
    if (prefix === "main " && outcome === "fails") throw new Error("Completion unavailable");
    return [{ label: "main", value: "main" }];
  });
  render(<MantineProvider><QuickOpen opened initialQuery="/" catalogue={{ projects: [] }} tabs={[]} sessionId="source"
    piCommands={[{ name: "review", source: "extension", argumentHint: "<branch>" }]} completeArguments={complete} runPiCommand={runPiCommand}
    onClose={vi.fn()} onOpenSession={vi.fn()} onFocusSession={vi.fn()} onOpenProject={vi.fn()} onNewSession={vi.fn()} /></MantineProvider>);
  const input = screen.getByRole<HTMLInputElement>("textbox");
  fireEvent.change(input, { target: { value: "/rev" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await screen.findByRole("option", { name: /^main$/ });
  expect(complete).toHaveBeenCalledWith("source", "review", "", expect.any(AbortSignal));
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(input.value).toBe("/review main"));
  expect(runPiCommand).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.getByRole<HTMLButtonElement>("button", { name: "Run" }).disabled).toBe(false));

  fireEvent.keyDown(input, { key: "Enter" });

  expect(runPiCommand).toHaveBeenCalledWith("/review main", "source");
});

it("cancels the continuation check when leaving the argument view", async () => {
  const runPiCommand = vi.fn();
  const close = vi.fn();
  let finishCheck!: (items: []) => void;
  const complete = vi.fn(async (_session: string, _command: string, prefix: string, _signal?: AbortSignal) =>
    prefix === "global " ? new Promise<[]>(resolve => { finishCheck = resolve; }) : [{ label: "global", value: "global" }]);
  render(<MantineProvider><QuickOpen opened embedded initialQuery="/guides gl" catalogue={{ projects: [] }} tabs={[]} sessionId="source"
    piCommands={[{ name: "guides", source: "extension", argumentHint: "<arguments>" }]} completeArguments={complete} runPiCommand={runPiCommand}
    onClose={close} onOpenSession={vi.fn()} onFocusSession={vi.fn()} onOpenProject={vi.fn()} onNewSession={vi.fn()} /></MantineProvider>);
  fireEvent.click(await screen.findByRole("option", { name: "global" }));
  const signal = complete.mock.calls.at(-1)?.[3];
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });

  expect(signal?.aborted).toBe(true);
  finishCheck([]);
  await screen.findByRole("option", { name: "Action: guides" });
  expect(runPiCommand).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
});

it("runs a Pi command with no argument on the first Enter", () => {
  const runPiCommand = vi.fn();
  const close = vi.fn();
  render(<MantineProvider><QuickOpen opened initialQuery="/" catalogue={{ projects: [] }} tabs={[]} sessionId="source"
    piCommands={[{ name: "compact", source: "native" }]} runPiCommand={runPiCommand}
    onClose={close} onOpenSession={vi.fn()} onFocusSession={vi.fn()} onOpenProject={vi.fn()} onNewSession={vi.fn()} /></MantineProvider>);
  const input = screen.getByRole<HTMLInputElement>("textbox");
  fireEvent.change(input, { target: { value: "/comp" } });

  fireEvent.keyDown(input, { key: "Enter" });

  expect(runPiCommand).toHaveBeenCalledWith("/compact", "source");
  expect(close).toHaveBeenCalledOnce();
});

const catalogue: ProjectCatalogue = { projects: [
  { path: "/repo", displayPath: "~/repo", name: "pi-chat", exists: true, modified: 1, sessionCount: 0, sessions: [] },
  { path: "/feature", displayPath: "~/trees/feature", name: "feature", exists: true, modified: 2, sessionCount: 1,
    repositoryName: "pi-chat", repositoryPath: "/repo", worktree: { branch: "feat/palette", detached: false, primary: false },
    sessions: [{ path: "/sessions/one", id: "one", title: "Improve search", nameSource: "manual", modified: 2, created: 0, messageCount: 1 }] },
  { path: "/detached", displayPath: "~/trees/review", name: "review", exists: true, modified: 0, sessionCount: 0, sessions: [],
    repositoryName: "pi-chat", worktree: { detached: true, primary: false, commit: "abcdef123456" } },
] };
function setup(data = catalogue, tabs: Tab[] = [], laterPaths?: ReadonlySet<string>) {
  const handlers = { onClose: vi.fn(), onFocusSession: vi.fn(), onOpenSession: vi.fn(), onOpenProject: vi.fn(), onNewSession: vi.fn(), onOpenFolder: vi.fn(), onOpenSettings: vi.fn() };
  const actions = buildSessionActions({ sessionId: "", connected: true, busy: false }, {
    newSession: handlers.onNewSession, closeSession: vi.fn(), parkSession: vi.fn(), archiveSession: vi.fn(),
    openSettings: handlers.onOpenSettings,
  }, undefined, [{ id: "folder-opening.open", name: "Open folder…", description: "Choose a folder", run: handlers.onOpenFolder }]);
  render(<MantineProvider><QuickOpen opened catalogue={data} tabs={tabs} actions={actions} laterPaths={laterPaths} {...handlers} /></MantineProvider>);
  return handlers;
}
function tab(sessionPath: string, status: Tab["status"]): Tab {
  return { sessionId: sessionPath, sessionPath, title: sessionPath, projectPath: "/repo", projectName: "repo", status };
}
it("labels an unsaved linked-worktree session by branch and repository, never New session", () => {
  const project = { ...catalogue.projects[1]!, sessionCount: 0, sessions: [] };
  const handlers = setup({ projects: [project] }, [{
    sessionId: "fresh", title: "New session", projectPath: project.path, projectName: project.name, status: "idle",
  }]);

  const row = screen.getByRole("option", { name: /Session: feat\/palette.*pi-chat/ });
  expect(within(row).getByText("feat/palette")).toBeTruthy();
  expect(within(row).queryByText(/New session/)).toBeNull();
  fireEvent.click(row);
  expect(handlers.onFocusSession).toHaveBeenCalledWith("fresh");
});
it("finds a worktree session by conversation title while displaying its branch", () => {
  setup();

  fireEvent.change(screen.getByRole("textbox"), { target: { value: "@Improve search" } });

  expect(screen.getAllByRole("option")).toHaveLength(1);
  const row = screen.getByRole("option", { name: /Session: feat\/palette.*pi-chat.*Improve search/ });
  expect(within(row).getByText("feat/palette")).toBeTruthy();
});
it("shows the reused status indicator per session, including the Later snooze icon", () => {
  const data: ProjectCatalogue = { projects: [{ path: "/repo", displayPath: "~/repo", name: "repo", exists: true, modified: 1, sessionCount: 3, sessions: [
    { path: "/sessions/run", id: "run", title: "Running", nameSource: "manual", modified: 3, created: 0, messageCount: 1 },
    { path: "/sessions/block", id: "block", title: "Blocked", nameSource: "manual", modified: 2, created: 0, messageCount: 1 },
    { path: "/sessions/later", id: "later", title: "Parked", nameSource: "manual", modified: 1, created: 0, messageCount: 1 },
  ] }] };
  setup(data, [{ ...tab("/sessions/run", "running"), title: "Running" }, { ...tab("/sessions/block", "blocked"), title: "Blocked" }], new Set(["/sessions/later"]));
  expect(within(screen.getByRole("option", { name: /Session: Running/ })).getByRole("img", { name: "Working" })).toBeTruthy();
  expect(within(screen.getByRole("option", { name: /Session: Blocked/ })).getByRole("img", { name: "Needs you" })).toBeTruthy();
  expect(screen.getByRole("option", { name: /Session: Parked/ }).querySelector(".tabler-icon-clock-pause")).not.toBeNull();
});
it("focuses a live session by runtime ID instead of reopening it by path", () => {
  const handlers = setup(catalogue, [{ ...tab("/sessions/one", "idle"), sessionId: "runtime", title: "Live title" }]);

  fireEvent.click(screen.getByRole("option", { name: /Session: feat\/palette.*Live title/ }));

  expect(handlers.onFocusSession).toHaveBeenCalledWith("runtime");
  expect(handlers.onOpenSession).not.toHaveBeenCalled();
});
it("identifies each type by icon and accessible name without visible right-hand labels", () => {
  setup();
  expect(within(screen.getByRole("option", { name: /Session: feat\/palette.*pi-chat.*Improve search/ })).getByRole("img", { name: "Ready" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "# Folders" }));
  expect(screen.getByRole("option", { name: /Folder action: pi-chat.*New session/ }).querySelector(".tabler-icon-folder-plus")).not.toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "% Worktrees" }));
  expect(screen.getByRole("option", { name: /Worktree: feat\/palette.*pi-chat/ }).querySelector(".tabler-icon-git-branch")).not.toBeNull();
  expect(screen.getByRole("option", { name: /Worktree: review.*detached at abcdef1/ })).toBeTruthy();
  expect(screen.queryByText("Worktree")).toBeNull();
  expect(screen.queryByText("Session")).toBeNull();
  expect(screen.queryByText("Folder")).toBeNull();
});
it.each([
  ["New session", "onNewSession"], ["Open folder…", "onOpenFolder"], ["Settings", "onOpenSettings"],
] as const)("activates the %s action through the existing callback", (title, callback) => {
  const handlers = setup();
  fireEvent.click(screen.getByRole("button", { name: "/ Actions" }));
  fireEvent.click(screen.getByRole("option", { name: new RegExp(`Action: ${title}`) }));
  expect(handlers[callback]).toHaveBeenCalledOnce();
  // Settings replaces the palette; it must not dismiss/reset its navigation state.
  expect(handlers.onClose).toHaveBeenCalledTimes(title === "Settings" ? 0 : 1);
});
it("offers actual sessions and a project-first fresh-session choice for a matching folder", () => {
  const latestData = { projects: [{ ...catalogue.projects[0]!, sessions: [{ path: "/sessions/latest", id: "latest", title: "Latest", nameSource: "manual" as const, modified: 3, created: 0, messageCount: 1 }] }] };
  const handlers = setup(latestData);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "pi-chat" } });
  expect(screen.queryByText("Open latest session")).toBeNull();
  fireEvent.click(screen.getByRole("option", { name: /Session: Latest/ }));
  expect(handlers.onOpenSession).toHaveBeenCalledWith("/sessions/latest");
  cleanup();

  const second = setup();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "#pi-chat" } });
  const row = screen.getByRole("option", { name: /Folder action: pi-chat.*New session/ });
  expect(within(row).getByText("pi-chat").getAttribute("data-size")).toBe("md");
  expect(within(row).getByText(/New session/).getAttribute("data-size")).toBe("xs");
  fireEvent.click(row);
  expect(second.onNewSession).toHaveBeenCalledWith("/repo");
});
it("offers only a new-session choice for a folder with no sessions", () => {
  setup();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "#pi-chat" } });
  expect(screen.getAllByRole("option")).toHaveLength(1);
  expect(screen.getByRole("option", { name: /pi-chat.*New session/ }).hasAttribute("disabled")).toBe(false);
});
it("keeps mouse hover inactive until pointer movement, and keyboard input clears it", () => {
  const latestData = { projects: [{ ...catalogue.projects[0]!, sessions: [{ path: "/sessions/latest", id: "latest", title: "Latest", nameSource: "manual" as const, modified: 3, created: 0, messageCount: 1 }] }] };
  setup(latestData);
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: "pi-chat" } });
  const rows = screen.getAllByRole("option");
  const root = rows[0]!.closest('[class*="pointerActive"]');
  expect(root).toBeNull();
  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(rows[1]!.getAttribute("aria-selected")).toBe("true");
  fireEvent.pointerMove(rows[0]!, { pointerType: "mouse", clientX: 10, clientY: 10 });
  expect(rows[0]!.getAttribute("aria-selected")).toBe("true");
  expect(rows[0]!.closest('[class*="pointerActive"]')).not.toBeNull();
  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(rows[1]!.getAttribute("aria-selected")).toBe("true");
  expect(rows[0]!.closest('[class*="pointerActive"]')).toBeNull();
});
it("ignores stationary pointer events after keyboard selection wraps", () => {
  setup();
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: "%" } });
  const rows = screen.getAllByRole("option");
  fireEvent.pointerMove(rows[0]!, { pointerType: "mouse", clientX: 10, clientY: 10 });
  fireEvent.keyDown(input, { key: "ArrowUp" });
  expect(rows[1]!.getAttribute("aria-selected")).toBe("true");

  fireEvent.pointerMove(rows[0]!, { pointerType: "mouse", clientX: 10, clientY: 10 });
  expect(rows[1]!.getAttribute("aria-selected")).toBe("true");

  fireEvent.pointerMove(rows[0]!, { pointerType: "mouse", clientX: 11, clientY: 10 });
  expect(rows[0]!.getAttribute("aria-selected")).toBe("true");
});
it("keeps existing project/session activation with new worktree identity", () => {
  const handlers = setup();
  fireEvent.click(screen.getByRole("option", { name: /Session: feat\/palette.*Improve search/ }));
  expect(handlers.onOpenSession).toHaveBeenCalledWith("/sessions/one");
  fireEvent.click(screen.getByRole("button", { name: "% Worktrees" }));
  fireEvent.click(screen.getByRole("option", { name: /Worktree: feat\/palette/ }));
  expect(handlers.onOpenProject).toHaveBeenCalledWith("/feature");
});
it("distinguishes an empty catalogue, an empty scope and no search matches", () => {
  setup({ projects: [] });
  expect(screen.getByText("No folders or sessions yet. Open a folder to get started.")).toBeTruthy();
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: "missing" } });
  expect(screen.getByText('Nothing matches “missing”.')).toBeTruthy();
  fireEvent.change(input, { target: { value: "%" } });
  expect(screen.getByText("No worktrees available.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "/ Actions" }));
  expect(screen.getAllByRole("option")).toHaveLength(3);
});
it("offers search or scopes when folders exist but no recent sessions are available", () => {
  setup({ projects: [catalogue.projects[0]!] });
  expect(screen.getByText("No recent sessions. Search or choose a scope.")).toBeTruthy();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "#" } });
  expect(screen.getAllByRole("option")).toHaveLength(1);
  expect(screen.getByRole("option", { name: /Folder action: pi-chat.*New session/ })).toBeTruthy();
});
it("wraps keyboard selection, activates worktrees, and resets selection after editing", () => {
  const handlers = setup();
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: "%" } });
  let rows = screen.getAllByRole("option");
  fireEvent.keyDown(input, { key: "ArrowUp" });
  expect(rows[1]!.getAttribute("aria-selected")).toBe("true");
  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(rows[0]!.getAttribute("aria-selected")).toBe("true");
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.change(input, { target: { value: "%palette" } });
  rows = screen.getAllByRole("option");
  expect(rows[0]!.getAttribute("aria-selected")).toBe("true");
  fireEvent.keyDown(input, { key: "Enter" });
  expect(handlers.onOpenProject).toHaveBeenCalledWith("/feature");
});
it("does nothing on Enter with no results or during IME composition", () => {
  const handlers = setup();
  const input = screen.getByRole("textbox");
  fireEvent.keyDown(input, { key: "Enter", isComposing: true });
  expect(handlers.onOpenSession).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: "missing" } });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(handlers.onOpenProject).not.toHaveBeenCalled();
  expect(handlers.onClose).not.toHaveBeenCalled();
});
it("clamps selection when the catalogue changes without a query edit", () => {
  const handlers = { onClose: vi.fn(), onFocusSession: vi.fn(), onOpenSession: vi.fn(), onOpenProject: vi.fn(), onNewSession: vi.fn() };
  const view = render(<MantineProvider><QuickOpen opened catalogue={catalogue} tabs={[]} {...handlers} /></MantineProvider>);
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: "%" } });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  view.rerender(<MantineProvider><QuickOpen opened catalogue={{ projects: [catalogue.projects[1]!] }} tabs={[]} {...handlers} /></MantineProvider>);
  expect(screen.getByRole("option").getAttribute("aria-selected")).toBe("true");
  fireEvent.keyDown(input, { key: "Enter" });
  expect(handlers.onOpenProject).toHaveBeenCalledWith("/feature");
});

it("cycles scopes with Tab and wraps Actions back to All even without results", () => {
  setup({ projects: [] });
  const input = screen.getByRole("textbox") as HTMLInputElement;
  input.focus();
  for (const [label, prefix] of [["# Folders", "#"], ["% Worktrees", "%"], ["@ Sessions", "@"], ["/ Actions", "/"], ["All", ""]]) {
    fireEvent.keyDown(input, { key: "Tab" });
    expect(input.value).toBe(prefix);
    expect(document.activeElement).toBe(input);
    expect(screen.getByRole("button", { name: label }).getAttribute("aria-pressed")).toBe("true");
  }
});
it("preserves search text while cycling forward and backward and resets result selection", () => {
  setup();
  const input = screen.getByRole("textbox") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "palette" } });
  fireEvent.keyDown(input, { key: "Tab", shiftKey: true });
  expect(input.value).toBe("/palette");
  fireEvent.keyDown(input, { key: "Tab" });
  expect(input.value).toBe("palette");
  fireEvent.change(input, { target: { value: "%" } });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "Tab", shiftKey: true });
  fireEvent.keyDown(input, { key: "Tab" });
  expect(screen.getAllByRole("option")[0]!.getAttribute("aria-selected")).toBe("true");
});

it("uses neutral styling and scopes focus the search input", () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "/ Actions" }));
  expect(document.activeElement).toBe(screen.getByRole("textbox"));
  const option = screen.getAllByRole("option")[0]!;
  expect(option.style.background).toBe("");
  expect(option.getAttribute("aria-selected")).toBe("true");
  expect(screen.getByRole("button", { name: "/ Actions" }).getAttribute("aria-pressed")).toBe("true");
});
