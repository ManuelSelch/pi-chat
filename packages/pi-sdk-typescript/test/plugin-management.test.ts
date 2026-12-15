import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PiClient } from "../src/client.js";
import { pluginSnapshotSchema } from "../src/protocol/v2.js";
import { fakeTransport } from "./fake-transport.js";
import { initialized, event } from "./v2-fixtures.js";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
const snapshot = (revision: number) => ({ revision, plugins: [{ id: "example", name: "Example", description: "Example plugin", enabled: true, status: "active" as const, generation: revision }] });

it("projects management responses and revisioned events into immutable public state", async () => {
  const fake = fakeTransport();
  const client = new PiClient({ endpoint: "ws://example/ws", transport: fake.factory });
  client.start(); vi.advanceTimersByTime(0);
  const socket = fake.sockets[0]!; socket.open();
  const reply = (result: unknown) => socket.message({ version: 2, type: "response", requestId: JSON.parse(socket.sent.at(-1)!).requestId, ok: true, result });
  reply({ ...initialized(), capabilities: [...initialized().capabilities, "plugin.rescan"], plugins: snapshot(1) });
  expect(client.getState().plugins).toEqual(snapshot(1));
  for (const [method, invoke] of [
    ["plugin.list", () => client.listPlugins()],
    ["plugin.enable", () => client.enablePlugin("example")],
    ["plugin.disable", () => client.disablePlugin("example")],
    ["plugin.restart", () => client.restartPlugin("example")],
    ["plugin.rescan", () => client.rescanPlugins()],
  ] as const) {
    const pending = invoke();
    expect(JSON.parse(socket.sent.at(-1)!)).toMatchObject({ method, params: method === "plugin.list" || method === "plugin.rescan" ? {} : { pluginId: "example" } });
    socket.message(event("server.plugins", snapshot(3)));
    reply(snapshot(2));
    await pending;
    expect(client.getState().plugins).toEqual(snapshot(3));
  }
  expect(Object.isFrozen(client.getState().plugins.plugins[0])).toBe(true);
  client.dispose();
});

it("sends rebuild explicitly and waits past the normal request deadline", async () => {
  const fake = fakeTransport();
  const client = new PiClient({ endpoint: "ws://example/ws", transport: fake.factory });
  client.start(); vi.advanceTimersByTime(0);
  const socket = fake.sockets[0]!; socket.open();
  const initial = snapshot(1);
  socket.message({ version: 2, type: "response", requestId: "sdk-1", ok: true, result: {
    ...initialized(), plugins: { ...initial, plugins: [{ ...initial.plugins[0]!, rebuildable: true }] },
  } });
  expect(client.getState().plugins.plugins[0]?.rebuildable).toBe(true);

  const pending = client.restartPlugin("example", { rebuild: true });
  const request = JSON.parse(socket.sent.at(-1)!);
  expect(request).toMatchObject({ method: "plugin.restart", params: { pluginId: "example", rebuild: true } });
  vi.advanceTimersByTime(59_000);
  socket.message({ version: 2, type: "response", requestId: request.requestId, ok: true, result: snapshot(2) });

  await expect(pending).resolves.toEqual(snapshot(2));
  client.dispose();
});

it("does not replay an uncertain plugin mutation and reconnect replaces even lower revisions", async () => {
  const fake = fakeTransport();
  const client = new PiClient({ endpoint: "ws://example/ws", transport: fake.factory });
  client.start(); vi.advanceTimersByTime(0);
  const socket = fake.sockets[0]!; socket.open();
  socket.message({ version: 2, type: "response", requestId: "sdk-1", ok: true, result: { ...initialized(), plugins: snapshot(8) } });
  const pending = expect(client.restartPlugin("example")).rejects.toMatchObject({ outcome: "unknown" });
  socket.end(); await pending;
  vi.advanceTimersByTime(250);
  const next = fake.sockets[1]!; next.open();
  expect(next.sent.map(value => JSON.parse(value).method)).toEqual(["server.initialize"]);
  const requestId = JSON.parse(next.sent[0]!).requestId;
  next.message({ version: 2, type: "response", requestId, ok: true, result: { ...initialized([], "new-process"), plugins: snapshot(1) } });
  expect(client.getState().plugins).toEqual(snapshot(1));
  client.dispose();
});

it("requires valid lifecycle records and bounded nonnegative counters", () => {
  expect(pluginSnapshotSchema.safeParse(snapshot(0)).success).toBe(true);
  for (const invalid of [{ ...snapshot(0), revision: -1 }, { revision: 1, plugins: [{ ...snapshot(1).plugins[0], status: "loaded" }] }])
    expect(pluginSnapshotSchema.safeParse(invalid).success).toBe(false);
});
