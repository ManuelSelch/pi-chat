import { expect, it, vi } from "vitest";
import { browserPluginPreferences } from "../browser-plugin-manager.js";

it("scopes browser preferences by endpoint and preserves unknown IDs", () => {
  const storage = { getItem: vi.fn(() => JSON.stringify({ removed: false })), setItem: vi.fn() };
  const preferences = browserPluginPreferences("ws://example/ws", storage);

  expect(preferences.read()).toEqual({ removed: false });
  preferences.write({ removed: false, browser: true });
  expect(storage.setItem).toHaveBeenCalledWith("pi-chat:plugins:ws://example/ws", JSON.stringify({ removed: false, browser: true }));
});

it("reports invalid preferences without overwriting them", () => {
  const storage = { getItem: vi.fn(() => '{"browser":"enabled"}'), setItem: vi.fn() };
  expect(() => browserPluginPreferences("local", storage).read()).toThrow("Invalid browser plugin preferences");
  expect(storage.setItem).not.toHaveBeenCalled();
});
