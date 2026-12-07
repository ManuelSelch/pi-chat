import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { PluginManagementDriver } from "../infra/plugin-management-driver.js";

let directory: string;
let app: PluginManagementDriver;
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), "plugin-management-")); app = new PluginManagementDriver(join(directory, "preferences.json")); await app.start(); });
afterEach(async () => { await app.dispose(); await rm(directory, { recursive: true, force: true }); });

test("two clients converge through events, reconnect repairs missed changes and a new server restores preferences", async () => {
  const first = await app.connect();
  const second = await app.connect();
  expect(first.getState().plugins.plugins[0]).toMatchObject({ enabled: false, status: "disabled" });
  await first.enablePlugin("example");
  await expect.poll(() => second.getState().plugins).toEqual(first.getState().plugins);
  expect(await second.listPlugins()).toEqual(first.getState().plugins);
  second.stop();
  await first.restartPlugin("example");
  await app.reconnect(second);
  expect(second.getState().plugins).toEqual(first.getState().plugins);
  expect(app.manager.mutations).toBe(2);
  await first.disablePlugin("example");
  await expect.poll(() => second.getState().plugins.plugins[0]?.status).toBe("disabled");
  await first.enablePlugin("example");
  await app.dispose();
  expect(app.manager.listeners.size).toBe(0);
  app = new PluginManagementDriver(join(directory, "preferences.json")); await app.start();
  const restored = await app.connect();
  expect(restored.getState().plugins.plugins[0]).toMatchObject({ enabled: true, status: "active" });
});

test("management errors and failed activation snapshots never expose raw failures", async () => {
  const client = await app.connect();
  app.manager.fail = true;
  await expect(client.enablePlugin("example")).rejects.toMatchObject({ code: "operationFailed", message: "The server operation failed." });
  app.manager.fail = false;
  app.manager.failSnapshot();
  await expect.poll(() => client.getState().plugins.plugins[0]?.error).toBe("Plugin lifecycle failed. Check the server logs.");
  expect((await client.listPlugins()).plugins[0]?.error).toBe("Plugin lifecycle failed. Check the server logs.");
  const other = await app.connect();
  expect(other.getState().plugins.plugins[0]?.error).toBe("Plugin lifecycle failed. Check the server logs.");
});

test("failed preference writes leave desired and runtime state unchanged", async () => {
  const client = await app.connect();
  const before = client.getState().plugins;
  await writeFile(join(directory, "preferences.json"), "corrupt");
  await expect(client.enablePlugin("example")).rejects.toMatchObject({ code: "operationFailed" });
  expect(await client.listPlugins()).toEqual(before);
  expect(app.manager.mutations).toBe(0);
});

test("management requires negotiation and validates IDs without invoking lifecycle code", async () => {
  const client = await app.connect([]);
  await expect(client.enablePlugin("example")).rejects.toMatchObject({ code: "unsupportedOperation" });
  const enabled = await app.connect();
  await expect(enabled.enablePlugin("")).rejects.toMatchObject({ code: "invalidRequest" });
  expect(app.manager.mutations).toBe(0);
});
