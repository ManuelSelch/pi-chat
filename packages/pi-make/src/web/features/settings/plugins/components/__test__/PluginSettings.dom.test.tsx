// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { afterEach, expect, it, vi } from "vitest";
import { PluginSettings } from "../PluginSettings.js";

const plugin = { id: "example", name: "Example", description: "Example capability", enabled: true, status: "active" as const, generation: 1, host: true };
afterEach(cleanup);

it("offers the native gear only for configurable plugins and shows pending settings", () => {
  const configure = vi.fn();
  const kaneo = { ...plugin, id: "kaneo", name: "Kaneo" };
  render(<MantineProvider><PluginSettings plugins={[plugin, kaneo]} connected busy={false}
    onEnable={vi.fn()} onRestart={vi.fn()} desktopSettings={{ kaneo: "pending" }} onConfigure={configure} /></MantineProvider>);

  expect(screen.queryByRole("button", { name: "Configure Example" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Configure Kaneo" }));
  expect(configure).toHaveBeenCalledWith("kaneo");
  expect(screen.getByText("Settings pending")).toBeTruthy();
  expect(screen.getByText("Reload Kaneo to apply.")).toBeTruthy();
});

it("does not allow native configuration for an external server", () => {
  render(<MantineProvider><PluginSettings plugins={[plugin]} connected busy={false}
    onEnable={vi.fn()} onRestart={vi.fn()} desktopSettings={{ example: "external" }} onConfigure={vi.fn()} /></MantineProvider>);

  expect((screen.getByRole("button", { name: "Configure Example" }) as HTMLButtonElement).disabled).toBe(true);
});

it("confirms a server-wide stop using the approved short copy", async () => {
  const enable = vi.fn();
  render(<MantineProvider><PluginSettings plugins={[plugin]} connected busy={false} onEnable={enable} onRestart={vi.fn()} /></MantineProvider>);

  fireEvent.click(screen.getByRole("switch", { name: "Enable Example" }));
  expect(enable).not.toHaveBeenCalled();
  expect(await screen.findByText("This disables the plugin for every client connected to this server.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Disable" }));
  expect(enable).toHaveBeenCalledWith("example", false);
});

it("renders an icon-only rescan and confirms a server-wide reload", async () => {
  const rescan = vi.fn();
  const reload = vi.fn();
  render(<MantineProvider><PluginSettings plugins={[plugin]} connected busy={false} onEnable={vi.fn()} onRestart={reload} onRescan={rescan} /></MantineProvider>);

  const scan = screen.getByRole("button", { name: "Rescan plugins" });
  expect(scan.textContent).toBe("");
  fireEvent.click(scan);
  expect(rescan).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Reload Example" }));

  expect(await screen.findByText("This reloads the plugin for every connected client. Chat sessions stay open.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Rebuild & reload" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Reload" }));
  expect(reload).toHaveBeenCalledExactlyOnceWith("example");
});

it("offers rebuild only inside the reload dialog and can dismiss without rebuilding", async () => {
  const reload = vi.fn();
  render(<MantineProvider><PluginSettings plugins={[{ ...plugin, rebuildable: true }]} connected busy={false} onEnable={vi.fn()} onRestart={reload} /></MantineProvider>);

  fireEvent.click(screen.getByRole("button", { name: "Reload Example" }));
  expect(await screen.findByRole("button", { name: "Rebuild & reload" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(reload).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Reload Example" }));
  fireEvent.click(await screen.findByRole("button", { name: "Rebuild & reload" }));

  expect(reload).toHaveBeenCalledExactlyOnceWith("example", true);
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
