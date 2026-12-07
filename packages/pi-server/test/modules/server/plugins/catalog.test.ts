import { expect, it, vi } from "vitest";
import { definePlugin } from "@manuelselch/pi-sdk/plugins";
import { createCatalogRuntime, type HostPluginCatalogEntry } from "../../../../src/plugins/catalog.js";
import type { ServerPluginServices } from "../../../../src/index.js";

const services: ServerPluginServices = { getSession: vi.fn(), sessionKey: vi.fn(), readMessageImage: vi.fn() };
function entry(id: string, defaultEnabled = true): HostPluginCatalogEntry {
  return { id, name: id, description: "Test plugin", defaultEnabled, host: true, web: false,
    load: vi.fn(async () => ({ createPlugin: () => ({ plugin: definePlugin({ id, host: () => ({ setup() {} }) }), rpcContracts: [] }) })) };
}

it("lists disabled catalog entries without executing their loader", async () => {
  const plugin = entry("disabled", false);
  const catalog = await createCatalogRuntime([plugin], services);

  await catalog.runtime.start();
  expect(plugin.load).not.toHaveBeenCalled();
  expect(catalog.management.snapshot().plugins[0]).toMatchObject({ enabled: false, status: "disabled" });

  await catalog.management.enable("disabled");
  expect(catalog.management.snapshot().plugins[0]?.status).toBe("active");
  await catalog.runtime.dispose();
});

it("isolates failed module loading and can retry without losing management", async () => {
  const broken = entry("broken");
  const healthy = entry("healthy");
  const original = broken.load;
  broken.load = vi.fn().mockRejectedValueOnce(new Error("private module path")).mockImplementation(original);
  const catalog = await createCatalogRuntime([broken, healthy], services);

  await catalog.runtime.start();
  expect(catalog.management.snapshot().plugins).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: "broken", enabled: true, status: "failed" }),
    expect.objectContaining({ id: "healthy", status: "active" }),
  ]));

  await catalog.management.restart("broken");
  expect(catalog.management.snapshot().plugins.find(plugin => plugin.id === "broken")?.status).toBe("active");
  await catalog.runtime.dispose();
});

it("never accepts attachment results from a stopped activation", async () => {
  let finish!: (value: []) => void;
  const result = new Promise<[]>((resolve) => { finish = resolve; });
  const plugin = entry("uploads");
  plugin.load = async () => ({ createPlugin: () => ({ plugin: definePlugin({ id: "uploads", host: () => ({ setup() {} }) }), rpcContracts: [], resolveAttachments: () => result }) });
  const catalog = await createCatalogRuntime([plugin], services);
  await catalog.runtime.start();

  const pending = catalog.resolveAttachments("session", []);
  const rejected = expect(pending).rejects.toThrow("Attachment activation ended");
  await catalog.management.disable("uploads");
  await expect(catalog.resolveAttachments("session", [])).rejects.toThrow("not enabled");
  await catalog.management.enable("uploads");
  finish([]);

  await rejected;
  await catalog.runtime.dispose();
});
