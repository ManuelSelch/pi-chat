// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import type { PiClient } from "@manuelselch/pi-sdk";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { afterEach, expect, it, vi } from "vitest";
import { projectWidgetContract, type ProjectWidget } from "../../../project-widget-contract.js";
import { ProjectWidgetsProvider, useProjectWidgetTabs } from "../../stores/project-widgets.js";
import { ProjectWidgetPanel } from "../ProjectWidgetPanel.js";

afterEach(cleanup);

function setup(initial: Partial<ProjectWidget>, serverEndpoint?: string) {
  const url = "http://127.0.0.1:41235/";
  let widget: ProjectWidget = { id: "dashboard", name: "Dashboard", status: "stopped", url: null, error: null, ...initial };
  const list = vi.fn(async () => ({ widgets: [widget] }));
  const start = vi.fn(async () => { widget = { ...widget, status: "ready", url, error: null }; return true; });
  const stop = vi.fn(async () => { widget = { ...widget, status: "stopped", url: null }; return true; });
  const details = vi.fn(async () => ({ command: "npm run dev", address: url, cwd: ".", logs: "Port is unavailable" }));
  const host: PluginUIHost = {
    activeSessionId: "worktree-session", sessions: [], connected: true, serverEndpoint,
    request: invoke => invoke({ plugin: (contract: unknown) => {
      expect(contract).toBe(projectWidgetContract);
      return { list, start, stop, details };
    } } as unknown as PiClient),
    createSession: vi.fn(), focusSession: vi.fn(), focusComposer: vi.fn(), openQuickSwitcher: vi.fn(),
    useOverlayFocus: () => ({ returnFocus: false, onExitTransitionEnd() {} }),
  };
  function Harness() {
    const tabs = useProjectWidgetTabs();
    return <>{tabs.tabs.map(tab => <button key={tab.id} onClick={() => tabs.select(tab.id)}>{tab.label}</button>)}
      <ProjectWidgetPanel active renderToolbar={content => content} RefreshAction={() => null}/></>;
  }
  render(<MantineProvider><ProjectWidgetsProvider host={host}><Harness/></ProjectWidgetsProvider></MantineProvider>);
  return { list, start, stop, details, url };
}

it("selects a saved widget by ID, renders the app without an address bar, and keeps the saved tab after stop", async () => {
  const { start, stop, url } = setup({});
  const tab = await screen.findByRole("button", { name: "Dashboard" });
  expect(start).not.toHaveBeenCalled();
  fireEvent.click(tab);
  expect((await screen.findByTitle("Dashboard")).getAttribute("src")).toBe(url);
  expect(start).toHaveBeenCalledWith({ sessionId: "worktree-session", id: "dashboard" });
  expect(screen.queryByText(url)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Dashboard options" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Stop Dashboard" }));
  expect(await screen.findByText("Dashboard is stopped")).toBeTruthy();
  expect(stop).toHaveBeenCalledWith({ sessionId: "worktree-session", id: "dashboard" });
  expect(screen.getByRole("button", { name: "Dashboard" })).toBeTruthy();
});

it("does not offer loopback widgets when the connected backend is on a different host", async () => {
  const { list, start } = setup({ status: "ready", url: "http://127.0.0.1:41235/" }, "wss://remote.example/ws");
  await Promise.resolve();
  expect(list).not.toHaveBeenCalled();
  expect(start).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Dashboard" })).toBeNull();
  expect(screen.queryByTitle("Dashboard")).toBeNull();
});

it("shows a failed launch and logs without retrying until the user asks", async () => {
  const { start, details } = setup({ status: "failed", error: "Port 4173 is already in use." });
  fireEvent.click(await screen.findByRole("button", { name: "Dashboard" }));
  expect(await screen.findByText("Port 4173 is already in use.")).toBeTruthy();
  expect(start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "View logs" }));
  expect(await screen.findByText("Port is unavailable")).toBeTruthy();
  expect(details).toHaveBeenCalledWith({ sessionId: "worktree-session", id: "dashboard" });
});
