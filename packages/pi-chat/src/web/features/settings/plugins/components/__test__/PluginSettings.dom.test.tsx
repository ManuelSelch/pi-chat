// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { afterEach, expect, it, vi } from "vitest";
import { PluginSettings } from "../PluginSettings.js";

const plugin = { id: "example", name: "Example", description: "Example capability", enabled: true, status: "active" as const, generation: 1, host: true };
afterEach(cleanup);

it("confirms a server-wide stop using the approved short copy", async () => {
  const enable = vi.fn();
  render(<MantineProvider><PluginSettings plugins={[plugin]} connected busy={false} onEnable={enable} onRestart={vi.fn()} /></MantineProvider>);

  fireEvent.click(screen.getByRole("switch", { name: "Enable Example" }));
  expect(enable).not.toHaveBeenCalled();
  expect(await screen.findByText("This disables the plugin for every client connected to this server.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Disable" }));
  expect(enable).toHaveBeenCalledWith("example", false);
});

it("keeps disabled entries discoverable and disables host controls offline", () => {
  render(<MantineProvider><PluginSettings plugins={[{ ...plugin, enabled: false, status: "disabled" }]} connected={false} busy={false} onEnable={vi.fn()} onRestart={vi.fn()} /></MantineProvider>);
  expect(screen.getByText("Example")).toBeTruthy();
  expect((screen.getByRole("switch", { name: "Enable Example" }) as HTMLInputElement).disabled).toBe(true);
});

it("changes browser-only plugins immediately without a server confirmation", () => {
  const enable = vi.fn();
  render(<MantineProvider><PluginSettings plugins={[{ ...plugin, host: false }]} connected busy={false} onEnable={enable} onRestart={vi.fn()} /></MantineProvider>);
  fireEvent.click(screen.getByRole("switch", { name: "Enable Example" }));
  expect(enable).toHaveBeenCalledWith("example", false);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("shows failed desired-enabled state and draft blockers without exposing restart", () => {
  render(<MantineProvider><PluginSettings plugins={[{ ...plugin, status: "failed", error: "Could not activate plugin.", blocker: "Send or discard unsent work first." }]} connected busy={false} onEnable={vi.fn()} onRestart={vi.fn()} /></MantineProvider>);
  expect(screen.getByRole("alert").textContent).toBe("Could not activate plugin.");
  expect((screen.getByRole("button", { name: "Retry Example" }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText("Send or discard unsent work first.")).toBeTruthy();
});
