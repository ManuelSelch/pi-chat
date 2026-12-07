import { expect, test, vi } from "vitest";
import { definePlugin, defineRemoteContract, type HostPluginContext } from "@manuelselch/pi-sdk/plugins";
import { createPluginManager } from "../../../../src/plugins.js";
const text = { parse(value: unknown): string { if (typeof value !== "string") throw new Error("Expected text"); return value; } };
const a = defineRemoteContract({ id: "a", version: 1, methods: { call: { input: text, output: text } } });
const b = defineRemoteContract({ ...a, id: "b" });
function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }

test("dispose aborts loading, never calls setup, and shares its cleanup promise", async () => {
  const entered = deferred(); const release = deferred(); const setup = vi.fn();
  const manager = createPluginManager([definePlugin({ id: "a", host: async () => { entered.resolve(); await release.promise; return { setup }; } })]);
  const starting = manager.start(); await entered.promise;
  const disposing = manager.dispose(); expect(manager.dispose()).toBe(disposing); release.resolve();
  await Promise.all([starting, disposing]); expect(setup).not.toHaveBeenCalled();
  await expect(manager.start()).rejects.toThrow("disposed"); await expect(manager.enable("a")).rejects.toThrow("disposed");
});

test("serializes stop cleanup before reactivation and rejects stale registrations", async () => {
  const entered = deferred(); const release = deferred(); const contexts: HostPluginContext[] = [];
  const setup = vi.fn((ctx: HostPluginContext) => {
    contexts.push(ctx); ctx.provide(a, { call: value => value });
    ctx.onCleanup(async () => { entered.resolve(); await release.promise; });
  });
  const manager = createPluginManager([definePlugin({ id: "a", provides: [a], host: () => ({ setup }) })]);
  await manager.start(); const stopped = manager.disable("a"); await entered.promise; const enabled = manager.enable("a");
  expect(setup).toHaveBeenCalledOnce(); expect(() => contexts[0]!.onCleanup(() => {})).toThrow("ended");
  release.resolve(); await Promise.all([stopped, enabled]); expect(setup).toHaveBeenCalledTimes(2);
  await manager.dispose();
});

test("cycles and mismatched dependencies fail before any setup", async () => {
  const setup = vi.fn();
  const manager = createPluginManager([
    definePlugin({ id: "a", provides: [a], requires: [b], host: () => ({ setup }) }),
    definePlugin({ id: "b", provides: [b], requires: [a], host: () => ({ setup }) }),
  ]);
  await manager.start(); expect(setup).not.toHaveBeenCalled(); expect(manager.list().every(item => item.status === "failed")).toBe(true); await manager.dispose();
  const mismatch = createPluginManager([definePlugin({ id: "b", requires: [defineRemoteContract({ ...a, version: 2 })], host: () => ({ setup }) })]);
  await mismatch.start(); expect(setup).not.toHaveBeenCalled(); await mismatch.dispose();
});

test("persistence precedes withdrawal and preserves unknown IDs", async () => {
  const entered = deferred(); const release = deferred(); let context!: HostPluginContext;
  const persist = vi.fn(async () => { entered.resolve(); await release.promise; });
  const manager = createPluginManager([definePlugin({ id: "a", provides: [a], host: () => ({ setup(ctx) { context = ctx; ctx.provide(a, { call: value => value }); } }) })], { desired: { removed: false }, persist });
  await manager.start(); const stopping = manager.disable("a"); await entered.promise;
  expect(context.signal.aborted).toBe(false); await expect(manager.client(a).call("live")).resolves.toBe("live");
  expect(persist).toHaveBeenCalledWith({ removed: false, a: false }); release.resolve(); await stopping;
  expect(context.signal.aborted).toBe(true); await manager.dispose();
});

test("failed preference writes leave active generations and snapshots unchanged", async () => {
  const persist = vi.fn(async () => { throw new Error("disk full"); }); let context!: HostPluginContext;
  const manager = createPluginManager([definePlugin({ id: "a", provides: [a], host: () => ({ setup(ctx) { context = ctx; ctx.provide(a, { call: value => value }); } }) })], { persist });
  await manager.start(); const before = manager.snapshot();
  await expect(manager.disable("a")).rejects.toThrow("disk full"); expect(manager.snapshot()).toEqual(before);
  expect(context.signal.aborted).toBe(false); await expect(manager.client(a).call("live")).resolves.toBe("live"); await manager.dispose();
});

test("no provider is published when setup fails after registration, and errors are safe", async () => {
  const cleanup = vi.fn();
  const manager = createPluginManager([definePlugin({ id: "a", provides: [a], host: () => ({ setup(ctx) {
    ctx.onCleanup(cleanup); ctx.provide(a, { call: value => value }); throw new Error("/private/secret-token");
  } }) })]);
  await manager.start(); await expect(manager.client(a).call("no")).rejects.toThrow("unavailable");
  expect(manager.list()[0]).toMatchObject({ status: "failed", enabled: true, error: "Plugin activation failed." });
  expect(JSON.stringify(manager.snapshot())).not.toContain("secret-token"); expect(cleanup).toHaveBeenCalledOnce(); await manager.dispose();
});

test("metadata defaults can be enabled as dependencies, but explicit disables cannot", async () => {
  const manager = createPluginManager([
    definePlugin({ id: "b", requires: [a], host: () => ({ setup() {} }) }),
    definePlugin({ id: "a", provides: [a], host: () => ({ setup(ctx) { ctx.provide(a, { call: value => value }); } }) }),
  ], { metadata: [{ id: "a", name: "A", description: "Provider", defaultEnabled: false }, { id: "b", name: "B", description: "Consumer", defaultEnabled: false }] });
  await manager.start(); expect(manager.list().map(item => item.status)).toEqual(["disabled", "disabled"]);
  await manager.enable("b"); expect(manager.list().every(item => item.status === "active")).toBe(true); await manager.dispose();
});

test("startup attempts a failed dependency only once, while explicit retry can recover it", async () => {
  const setup = vi.fn(() => { throw new Error("offline"); });
  const manager = createPluginManager([
    definePlugin({ id: "b", requires: [a], host: () => ({ setup() {} }) }),
    definePlugin({ id: "a", provides: [a], host: () => ({ setup }) }),
  ]);
  await manager.start(); expect(setup).toHaveBeenCalledOnce();
  await expect(manager.enable("a")).rejects.toThrow("offline"); expect(setup).toHaveBeenCalledTimes(2);
  await manager.dispose();
});

test("disposal releases consumers before their providers regardless of declaration order", async () => {
  const order: string[] = [];
  const manager = createPluginManager([
    definePlugin({ id: "b", requires: [a], host: () => ({ setup(ctx) { ctx.onCleanup(() => { order.push("b"); }); } }) }),
    definePlugin({ id: "a", provides: [a], host: () => ({ setup(ctx) { ctx.provide(a, { call: value => value }); ctx.onCleanup(() => { order.push("a"); }); } }) }),
  ]);
  await manager.start(); await manager.dispose(); expect(order).toEqual(["b", "a"]);
});

test("reserves a stopping provider against startup dependents while persistence is pending", async () => {
  const setupEntered = deferred(); const setupRelease = deferred();
  const writeEntered = deferred(); const writeRelease = deferred();
  const consumerSetup = vi.fn();
  const manager = createPluginManager([
    definePlugin({ id: "a", provides: [a], host: () => ({ async setup(ctx) { setupEntered.resolve(); await setupRelease.promise; ctx.provide(a, { call: value => value }); } }) }),
    definePlugin({ id: "b", requires: [a], host: () => ({ setup: consumerSetup }) }),
  ], { persist: async () => { writeEntered.resolve(); await writeRelease.promise; } });
  const starting = manager.start(); await setupEntered.promise;
  const stopping = manager.disable("a"); await writeEntered.promise;

  setupRelease.resolve(); await starting;
  expect(consumerSetup).not.toHaveBeenCalled();
  writeRelease.resolve(); await stopping;

  expect(manager.list().find(plugin => plugin.id === "a")?.status).toBe("disabled");
  expect(manager.list().find(plugin => plugin.id === "b")?.status).not.toBe("active");
  await manager.dispose();
});
