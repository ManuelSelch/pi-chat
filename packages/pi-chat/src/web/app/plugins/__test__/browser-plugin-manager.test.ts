import { describe, expect, it, vi } from "vitest";
import { createBrowserPluginManager, type BrowserPluginEntry } from "../browser-plugin-manager.js";

function fixture(host = false) {
  const ui = { Provider: ({ children }: { children: unknown }) => children };
  const load = vi.fn(async () => ({ id: "example", ui }));
  const entry = { id: "example", name: "Example", description: "Example plugin", defaultEnabled: true, host, web: true, load } as BrowserPluginEntry;
  const save = vi.fn();
  return { manager: createBrowserPluginManager([entry], { read: () => ({}), write: save }), load, save };
}

describe("browser plugin management", () => {
  it("loads enabled browser entries, disables them and starts a fresh generation", async () => {
    const { manager, load, save } = fixture();
    await manager.reconcile();
    expect(manager.snapshot().plugins[0]?.status).toBe("active");
    const generation = manager.snapshot().loaded[0]?.generation;

    await manager.setEnabled("example", false);
    expect(manager.snapshot().loaded).toHaveLength(0);
    expect(save).toHaveBeenLastCalledWith({ example: false });

    await manager.setEnabled("example", true);
    expect(manager.snapshot().loaded[0]?.generation).toBeGreaterThan(generation!);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("does not load disabled entries", async () => {
    const { load } = fixture();
    const entry = { id: "example", name: "Example", description: "", defaultEnabled: false, host: false, web: true, load } as BrowserPluginEntry;
    const manager = createBrowserPluginManager([entry], { read: () => ({}), write: vi.fn() });
    await manager.reconcile();
    expect(load).not.toHaveBeenCalled();
    expect(manager.snapshot().plugins[0]?.status).toBe("disabled");
  });

  it("suspends host UI without destroying a retained draft", async () => {
    const { manager } = fixture(true);
    manager.setServer({ revision: 1, plugins: [{ id: "example", name: "Example", description: "", enabled: true, status: "active", generation: 1 }] }, true);
    await manager.reconcile();
    manager.setDrafts(["example"]);
    const generation = manager.snapshot().loaded[0]?.generation;

    manager.setServer({ revision: 2, plugins: [{ id: "example", name: "Example", description: "", enabled: false, status: "disabled", generation: 1 }] }, true);
    await manager.reconcile();
    expect(manager.snapshot().loaded[0]).toMatchObject({ active: false, generation });

    manager.setServer({ revision: 3, plugins: [{ id: "example", name: "Example", description: "", enabled: true, status: "active", generation: 2 }] }, true);
    await manager.reconcile();
    expect(manager.snapshot().loaded[0]).toMatchObject({ active: true, generation });
    expect(() => manager.assertMutable("example")).toThrow("unsent work");
  });

  it("lists a host-only catalog entry without a browser loader", async () => {
    const entry = { id: "host-only", name: "Host Only", description: "Server capability", defaultEnabled: true, host: true, web: false } as BrowserPluginEntry;
    const manager = createBrowserPluginManager([entry], { read: () => ({}), write: vi.fn() });
    manager.setServer({ revision: 1, plugins: [{ id: "host-only", name: "Host Only", description: "Server capability", enabled: true, status: "active", generation: 1 }] }, true);

    await manager.reconcile();

    expect(manager.snapshot().plugins[0]).toMatchObject({ host: true, enabled: true, status: "active" });
    expect(manager.snapshot().loaded).toHaveLength(0);
  });

  it("projects newly discovered host-only plugins without disturbing mounted browser code", async () => {
    const { manager, load } = fixture();
    await manager.reconcile();
    const [existing] = manager.snapshot().loaded;

    manager.setServer({ revision: 1, plugins: [{ id: "local", name: "Local plugin", description: "", enabled: false, status: "disabled", generation: 0 }] }, true);
    await manager.reconcile();

    expect(manager.snapshot().plugins[0]).toMatchObject({ id: "local", host: true, enabled: false });
    expect(() => manager.assertMutable("local")).not.toThrow();
    expect(manager.snapshot().loaded[0]).toMatchObject({ active: true, generation: existing?.generation });
    expect(load).toHaveBeenCalledOnce();
  });

  it("does not mutate preferences or UI when persistence fails", async () => {
    const { manager, save } = fixture();
    await manager.reconcile();
    save.mockImplementation(() => { throw new Error("Storage full"); });
    await expect(manager.setEnabled("example", false)).rejects.toThrow("Storage full");
    expect(manager.snapshot().plugins[0]?.enabled).toBe(true);
    expect(manager.snapshot().loaded).toHaveLength(1);
  });

  it("isolates failed loading and retries explicitly", async () => {
    const { manager, load } = fixture();
    load.mockRejectedValueOnce(new Error("private module path"));
    await manager.reconcile();
    expect(manager.snapshot().plugins[0]).toMatchObject({ enabled: true, status: "failed", error: "Could not load plugin. Retry to start it again." });

    await manager.restart("example");
    expect(manager.snapshot().plugins[0]?.status).toBe("active");
  });
});
