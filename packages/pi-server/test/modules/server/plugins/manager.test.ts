import { expect, test, vi } from "vitest";
import { definePlugin, defineRemoteContract, type HostPluginContext, type Plugin } from "@manuelselch/pi-sdk/plugins";
import { createPluginManager } from "../../../../src/plugins/manager.js";

const text = { parse(value: unknown): string { if (typeof value !== "string") throw new Error("Expected text"); return value; } };
const contract = defineRemoteContract({ id: "provider", version: 1, methods: { call: { input: text, output: text } } });
function host(setup: (ctx: HostPluginContext) => void | Promise<void>, id = "provider"): Plugin {
  return definePlugin({ id, provides: id === "provider" ? [contract] : [], host: () => ({ setup }) });
}
function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }

test("enable-call-disable-reenable preserves independent plugins and generations", async () => {
  const cleanup = vi.fn();
  const other = vi.fn();
  const manager = createPluginManager([host(ctx => { ctx.provide(contract, { call: value => value }); ctx.onCleanup(cleanup); }), host(other, "other")]);
  await manager.start();
  const client = manager.client(contract);
  await expect(client.call("ok")).resolves.toBe("ok");
  await manager.disable("provider");
  await expect(client.call("no")).rejects.toThrow("unavailable");
  await manager.enable("provider");
  await expect(client.call("again")).resolves.toBe("again");
  expect(manager.list()[0]).toMatchObject({ enabled: true, status: "active", generation: 2 });
  expect(other).toHaveBeenCalledOnce();
  expect(cleanup).toHaveBeenCalledOnce();
  await manager.dispose();
});

test("setup stages providers and disable aborts immediately but waits to clean up", async () => {
  const entered = deferred(); const release = deferred(); const cleanup = vi.fn(); let context!: HostPluginContext;
  const manager = createPluginManager([host(async ctx => { context = ctx; ctx.onCleanup(cleanup); ctx.provide(contract, { call: value => value }); entered.resolve(); await release.promise; })]);
  const starting = manager.start(); await entered.promise;
  await expect(manager.client(contract).call("staged")).rejects.toThrow("unavailable");
  const disabled = manager.disable("provider");
  expect(context.signal.aborted).toBe(true);
  expect(cleanup).not.toHaveBeenCalled(); release.resolve();
  await Promise.all([starting, disabled]); expect(cleanup).toHaveBeenCalledOnce();
  expect(manager.list()[0]?.status).toBe("disabled"); await manager.dispose();
});

test("startup isolates failures and cleanup failure poisons only its activation", async () => {
  const released = vi.fn();
  const manager = createPluginManager([host(ctx => { ctx.onCleanup(released); ctx.onCleanup(() => { throw new Error("cleanup secret"); }); throw new Error("setup secret"); }), host(() => {}, "other")]);
  await expect(manager.start()).resolves.toBeUndefined();
  expect(manager.list().map(item => item.status)).toEqual(["failed", "active"]);
  await expect(manager.restart("provider")).rejects.toThrow("cleanup");
  expect(released).toHaveBeenCalledOnce(); await expect(manager.dispose()).rejects.toThrow("cleanup");
});

test("validates dependency graph before setup and blocks stopping active providers", async () => {
  const setup = vi.fn();
  const consumer = definePlugin({ id: "consumer", requires: [contract], host: () => ({ setup }) });
  const missing = createPluginManager([consumer]); await missing.start(); expect(setup).not.toHaveBeenCalled(); expect(missing.list()[0]?.status).toBe("failed"); await missing.dispose();
  const manager = createPluginManager([consumer, host(ctx => ctx.provide(contract, { call: value => value }))]);
  await manager.start(); expect(setup).toHaveBeenCalledOnce();
  await expect(manager.disable("provider")).rejects.toThrow("dependent");
  await expect(manager.restart("provider")).rejects.toThrow("dependent");
  await manager.disable("consumer"); await manager.disable("provider"); await manager.dispose();
});

test("does not override explicitly disabled dependencies or mutate on persistence failure", async () => {
  const setup = vi.fn(); const persist = vi.fn(async () => { throw new Error("disk full"); });
  const consumer = definePlugin({ id: "consumer", requires: [contract], host: () => ({ setup }) });
  const manager = createPluginManager([host(() => {}), consumer], { desired: { provider: false, consumer: false }, persist });
  await manager.start(); const before = manager.snapshot();
  await expect(manager.enable("consumer")).rejects.toThrow("disabled");
  await expect(manager.enable("provider")).rejects.toThrow("disk full");
  expect(manager.snapshot()).toEqual(before); expect(setup).not.toHaveBeenCalled(); await manager.dispose();
});

test("rejects stale in-flight results after restart and emits revisioned snapshots", async () => {
  const release = deferred(); const listener = vi.fn();
  const manager = createPluginManager([host(ctx => ctx.provide(contract, { call: async value => { await release.promise; return value; } }))]);
  const unsubscribe = manager.subscribe(listener); await manager.start();
  const result = manager.client(contract).call("old"); const stale = expect(result).rejects.toThrow("unavailable");
  await manager.restart("provider"); release.resolve(); await stale;
  expect(manager.snapshot().revision).toBeGreaterThan(1); expect(listener).toHaveBeenCalled(); unsubscribe(); await manager.dispose();
});
