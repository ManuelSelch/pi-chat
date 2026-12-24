import { expect, it, vi } from "vitest";
import { definePlugin } from "@manuelselch/pi-sdk/plugins";
import { createCatalogRuntime, type HostPluginCatalogEntry } from "../../../../src/plugins/catalog.js";
import type { ServerPluginServices } from "../../../../src/index.js";

const services: ServerPluginServices = {
  getSession: vi.fn(), sessionKey: vi.fn(), readMessageImage: vi.fn(), onSessionEnded: vi.fn(), getSessions: vi.fn(),
  withSessionScope: vi.fn(), createSession: vi.fn(), relocateSession: vi.fn(), archiveSession: vi.fn(),
};

it("delivers only a plugin’s own settings to its factory without publishing values", async () => {
  const one = entry("one");
  const two = entry("two");
  const inputs = new Map<string, unknown>();
  for (const plugin of [one, two]) {
    const load = plugin.load;
    plugin.load = vi.fn(async () => {
      const module = await load();
      return { createPlugin: (services, settings) => {
        inputs.set(plugin.id, settings);
        return module.createPlugin(services);
      } };
    });
  }
  const catalog = await createCatalogRuntime([one, two], services, undefined, undefined, {
    one: { apiKey: "sample-one" }, two: { apiKey: "sample-two" },
  });
  await catalog.runtime.start();
  await catalog.management.restart("one");

  expect(inputs.get("one")).toEqual({ apiKey: "sample-one" });
  expect(inputs.get("two")).toEqual({ apiKey: "sample-two" });
  const twoBefore = catalog.management.snapshot().plugins.find(plugin => plugin.id === "two");

  await catalog.reloadPluginSettings("one", { apiKey: "sample-replacement" });
  expect(inputs.get("one")).toEqual({ apiKey: "sample-replacement" });
  await catalog.management.restart("one");
  expect(inputs.get("one")).toEqual({ apiKey: "sample-replacement" });
  expect(catalog.management.snapshot().plugins.find(plugin => plugin.id === "two")).toEqual(twoBefore);

  vi.mocked(one.load).mockRejectedValueOnce(new Error("unloadable build"));
  await expect(catalog.reloadPluginSettings("one", { apiKey: "sample-rejected" })).rejects.toThrow();
  await catalog.management.restart("one");
  expect(inputs.get("one")).toEqual({ apiKey: "sample-replacement" });

  await catalog.reloadPluginSettings("one", undefined);
  expect(inputs.get("one")).toBeUndefined();
  expect(JSON.stringify(catalog.management.snapshot())).not.toContain("sample-");
  await catalog.runtime.dispose();
});

it("retains the active generation when the replacement build cannot load", async () => {
  const plugin = entry("example");
  const load = vi.mocked(plugin.load);
  const catalog = await createCatalogRuntime([plugin], services);
  await catalog.runtime.start();
  const before = catalog.management.snapshot();

  load.mockRejectedValueOnce(new Error("unloadable build"));
  await expect(catalog.management.restart("example")).rejects.toThrow();

  expect(catalog.management.snapshot()).toEqual(before);
  await catalog.runtime.dispose();
});

it("runs the build before loading a fresh generation, and never builds on plain reload", async () => {
  const plugin = entry("example");
  const rebuild = vi.fn(async () => {});
  const catalog = await createCatalogRuntime([{ ...plugin, rebuild }], services);
  await catalog.runtime.start();
  expect(catalog.management.snapshot().plugins[0]).toMatchObject({ rebuildable: true, generation: 1 });

  await catalog.management.restart("example");

  expect(rebuild).not.toHaveBeenCalled();
  vi.mocked(plugin.load).mockClear();

  await catalog.management.restart("example", true);

  expect(rebuild).toHaveBeenCalledOnce();
  expect(plugin.load).toHaveBeenCalledExactlyOnceWith(true);
  expect(rebuild.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(plugin.load).mock.invocationCallOrder[0]!);
  expect(catalog.management.snapshot().plugins[0]).toMatchObject({ status: "active", generation: 3 });
  await catalog.runtime.dispose();
});

it("keeps the active generation and reports a safe error if the build fails", async () => {
  const plugin = entry("example");
  const rebuild = vi.fn().mockRejectedValue(new Error("/private/build/output"));
  const catalog = await createCatalogRuntime([{ ...plugin, rebuild }], services);
  await catalog.runtime.start();
  const before = catalog.management.snapshot();
  vi.mocked(plugin.load).mockClear();

  await expect(catalog.management.restart("example", true)).rejects.toThrow("The previous build is still active.");

  expect(catalog.management.snapshot()).toEqual(before);
  expect(plugin.load).not.toHaveBeenCalled();
  await catalog.runtime.dispose();
});

it("publishes a matching web build only on activation and restores the previous pair after failed setup", async () => {
  const active = new Set<string>();
  const host = (version: string, fail = false) => ({ createPlugin: () => ({
    plugin: definePlugin({ id: "example", host: () => ({ setup(context) {
      active.add(version);
      context.onCleanup(() => { active.delete(version); });
      if (fail) throw new Error("private setup failure");
    } }) }), rpcContracts: [],
  }) });
  const rebuildPair = vi.fn()
    .mockResolvedValueOnce({ host: host("first"), webBuild: "first" })
    .mockResolvedValueOnce({ host: host("broken", true), webBuild: "broken" });
  const catalog = await createCatalogRuntime([{ ...entry("example"), web: true, load: async () => host("bundled"), rebuildPair }], services);
  await catalog.runtime.start();
  const activeBuilds: (string | undefined)[] = [];
  catalog.management.subscribe(snapshot => {
    const plugin = snapshot.plugins[0]!;
    if (plugin.status === "active") activeBuilds.push(plugin.webBuild);
  });

  await expect(catalog.management.restart("example", true)).resolves.toMatchObject({ plugins: [{ status: "active", webBuild: "first" }] });
  expect([...active]).toEqual(["first"]);

  await expect(catalog.management.restart("example", true)).rejects.toThrow("previous build was restored");
  expect(catalog.management.snapshot().plugins[0]).toMatchObject({ status: "active", webBuild: "first" });
  expect(activeBuilds).toEqual(["first", "first"]);
  expect([...active]).toEqual(["first"]);

  await catalog.management.disable("example");
  await catalog.management.enable("example");
  expect([...active]).toEqual(["first"]);

  await expect(catalog.management.restart("example", false, "broken")).rejects.toThrow();
  expect([...active]).toEqual(["first"]);
  await catalog.management.restart("example", false, "first");
  expect(catalog.management.snapshot().plugins[0]?.webBuild).toBeUndefined();
  expect([...active]).toEqual(["bundled"]);
  await catalog.runtime.dispose();
});

it("rejects rebuild requests for plugins without a build hook and for disabled plugins", async () => {
  const rebuild = vi.fn(async () => {});
  const catalog = await createCatalogRuntime([entry("installed"), { ...entry("disabled", false), rebuild }], services);
  await catalog.runtime.start();

  await expect(catalog.management.restart("installed", true)).rejects.toThrow("does not support rebuilding");
  await expect(catalog.management.restart("disabled", true)).rejects.toThrow("Enable disabled");
  expect(rebuild).not.toHaveBeenCalled();
  await catalog.runtime.dispose();
});

it("registers new catalog entries as disabled without loading or stopping plugins", async () => {
  const bundled = entry("bundled");
  const local = entry("local");
  const catalog = await createCatalogRuntime([bundled], services, undefined, async () => [local]);
  await catalog.runtime.start();
  const active = catalog.management.snapshot().plugins[0];

  const rescanned = await catalog.management.rescan!();

  expect(rescanned.plugins).toEqual([active, expect.objectContaining({ id: "local", status: "disabled", enabled: false })]);
  expect(local.load).not.toHaveBeenCalled();
  expect(await catalog.management.rescan!()).toEqual(rescanned);
  expect((await catalog.management.enable("local")).plugins[1]?.status).toBe("active");
  await catalog.runtime.dispose();
});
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
