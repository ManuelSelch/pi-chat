// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { savedServersUI } from "../index.js";
import { loadServers, saveServers } from "../lib/servers-store.js";

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const Provider = savedServersUI.Provider!;
const Overlay = savedServersUI.Overlay!;
const useAction = savedServersUI.commands![0]!.useAction;
function Launcher() {
  const action = useAction();
  return <button disabled={action.disabled} onClick={action.run}>Switch server…</button>;
}

const origin = "https://linux.example";
const homeEndpoint = "ws://localhost:3000/ws";
function start(endpoint = homeEndpoint, configured = true) {
  const select = vi.fn(async () => true);
  const host: PluginUIHost = {
    serverEndpoint: endpoint, connected: false, sessions: [], activeSessionId: null,
    workspaceConnection: configured ? { homeEndpoint, homeLabel: "This Mac", select } : undefined,
    request: vi.fn(), createSession: vi.fn(), focusSession: vi.fn(), focusComposer: vi.fn(), openQuickSwitcher: vi.fn(),
    useOverlayFocus: () => ({ returnFocus: false, onExitTransitionEnd() {} }),
  };
  render(<MantineProvider env="test"><Provider host={host}><Launcher /><Overlay /></Provider></MantineProvider>);
  return select;
}

it("delegates the switch to the shell even when disconnected", async () => {
  saveServers([{ name: "Linux Box", origin }]);
  const select = start();
  fireEvent.click(screen.getByRole("button", { name: "Switch server…" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Switch server" }));
  expect(dialog.getByRole("button", { name: "This Mac" }).getAttribute("aria-current")).toBe("true");
  fireEvent.click(dialog.getByRole("button", { name: "Linux Box" }));
  expect(select).toHaveBeenCalledWith("wss://linux.example/ws");
});

it("adds a profile and delegates connecting without writing an active selection", async () => {
  const select = start();
  fireEvent.click(screen.getByRole("button", { name: "Switch server…" }));
  fireEvent.click(await screen.findByRole("button", { name: "Add server…" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Add server" }));
  fireEvent.change(dialog.getByRole("textbox", { name: "Name" }), { target: { value: "Linux Box" } });
  fireEvent.change(dialog.getByRole("textbox", { name: "Pi Chat URL" }), { target: { value: origin } });
  fireEvent.click(dialog.getByRole("button", { name: "Connect" }));
  expect(select).toHaveBeenCalledWith("wss://linux.example/ws");
  expect(loadServers("http:")).toEqual([{ name: "Linux Box", origin }]);
});

it("offers a return to the original workspace inside the picker when switched", async () => {
  saveServers([{ name: "Linux Box", origin }]);
  const select = start("wss://linux.example/ws");
  fireEvent.click(screen.getByRole("button", { name: "Switch server…" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Switch server" }));
  expect(dialog.getByRole("button", { name: "Linux Box" }).getAttribute("aria-current")).toBe("true");
  fireEvent.click(dialog.getByRole("button", { name: "Back to This Mac" }));
  expect(select).toHaveBeenCalledWith(null);
});

it("does not offer switching when the embedding shell lacks the connection capability", () => {
  start(homeEndpoint, false);
  expect((screen.getByRole("button", { name: "Switch server…" }) as HTMLButtonElement).disabled).toBe(true);
});
