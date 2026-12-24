// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { afterEach, expect, it, vi } from "vitest";
import { PluginSettingsContainer } from "../PluginSettingsContainer.js";

const { postMessage, reload } = vi.hoisted(() => ({ postMessage: vi.fn(), reload: vi.fn() }));
vi.mock("../../../../../app/plugins/ManagedPlugins.js", () => ({ usePluginManagement: () => ({
  connected: true, busy: false, plugins: [{ id: "kaneo", name: "Kaneo", host: true, enabled: true, status: "active" }],
  enable: vi.fn(), reload,
}) }));
vi.mock("../../desktop-plugin-settings.js", async importOriginal => ({
  ...await importOriginal<typeof import("../../desktop-plugin-settings.js")>(), pluginSettingsBridge: () => ({ postMessage }),
}));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it("uses native reload to apply pending settings, then returns to ordinary reload", async () => {
  postMessage.mockImplementation(async request => ({ kaneo: request?.reload ? "saved" : "pending" }));
  reload.mockImplementation((_id, _rebuild, apply?: () => Promise<void>) => { void apply?.(); });
  render(<MantineProvider><PluginSettingsContainer visible /></MantineProvider>);
  expect(await screen.findByText("Reload Kaneo to apply.")).toBeTruthy();
  expect(postMessage).toHaveBeenCalledExactlyOnceWith(null);

  fireEvent.click(screen.getByRole("button", { name: "Reload Kaneo" }));
  fireEvent.click(await screen.findByRole("button", { name: "Reload" }));
  expect(await screen.findByText("Settings saved")).toBeTruthy();
  expect(postMessage).toHaveBeenLastCalledWith({ reload: "kaneo", rebuild: false });

  fireEvent.click(screen.getByRole("button", { name: "Reload Kaneo" }));
  fireEvent.click(await screen.findByRole("button", { name: "Reload" }));
  await waitFor(() => expect(reload).toHaveBeenLastCalledWith("kaneo", false));
  expect(postMessage).toHaveBeenCalledTimes(2);
});
