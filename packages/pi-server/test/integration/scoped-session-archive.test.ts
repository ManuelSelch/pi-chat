import { once } from "node:events";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import WebSocket from "ws";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { PiClient, createWebSocketTransport } from "@manuelselch/pi-sdk";
import { definePlugin, defineRemoteContract } from "@manuelselch/pi-sdk/plugins";
import { z } from "zod";
import { createPiServer, type PiServer, type ServerPluginServices } from "../../src/index.js";
import { FakeRuntimeAdapter } from "../infra/fake-runtime-adapter.js";

// A scoped plugin archive must update the published catalogue, not only the open-session inventory.
const contract = defineRemoteContract({
  id: "scoped-archive", version: 1,
  methods: { archive: { input: z.object({ projectPath: z.string() }).strict(), output: z.object({ closed: z.number().int() }).strict() } },
});

let server: PiServer;
let client: PiClient;
let root: string;
let sessionPath: string;
let listAll: () => Promise<void>;

beforeEach(async () => {
  listAll = async () => {};
  root = await mkdtemp(join(tmpdir(), "scoped-archive-"));
  const project = join(root, "project");
  const sessions = join(root, "sessions");
  await mkdir(project, { recursive: true });
  await mkdir(sessions, { recursive: true });
  sessionPath = join(sessions, "one.jsonl");
  const siblingPath = join(sessions, "two.jsonl");
  await writeFile(sessionPath, JSON.stringify({ type: "session", id: "one", cwd: project }) + "\n");
  await writeFile(siblingPath, JSON.stringify({ type: "session", id: "two", cwd: project }) + "\n");
  const runtime = new FakeRuntimeAdapter("one");
  const snapshot = runtime.snapshot.bind(runtime);
  vi.spyOn(runtime, "snapshot").mockImplementation(() => ({ ...snapshot(), projectPath: project, sessionPath }));
  const createScopedPlugin = (services: ServerPluginServices) => definePlugin({
    id: contract.id, provides: [contract],
    host: async () => ({ setup(ctx) {
      ctx.provide(contract, {
        archive: async ({ projectPath }) => {
          let closed = 0;
          await services.withSessionScope([projectPath], async scope => {
            await scope.archiveAndClose(scope.sessions.map(session => session.sessionId), async () => { closed = scope.sessions.length; });
          });
          return { closed };
        },
      });
    } }),
  });
  server = await createPiServer({
    runtime,
    plugins: services => [createScopedPlugin(services)],
    pluginRpcContracts: [contract],
    catalogue: {
      homeDirectory: null, sessionsDirectory: sessions, metadataFile: join(root, "metadata.json"),
      lister: { listAll: async () => {
        await listAll();
        const date = new Date();
        return [
          { path: sessionPath, id: "one", cwd: project, modified: date, created: date, messageCount: 1 },
          { path: siblingPath, id: "two", cwd: project, modified: date, created: date, messageCount: 1 },
        ];
      } },
    },
  });
  server.httpServer.listen(0, "127.0.0.1");
  await once(server.httpServer, "listening");
  client = new PiClient({
    endpoint: `ws://127.0.0.1:${(server.httpServer.address() as AddressInfo).port}/ws`,
    transport: createWebSocketTransport(url => new WebSocket(url)), capabilities: ["plugin.call"],
  });
  client.start();
  await expect.poll(() => client.getState().connection.phase).toBe("ready");
});
afterEach(async () => {
  client.stop();
  await server.close();
  await rm(root, { recursive: true, force: true });
});

test("a scoped archive marks saved history archived before publishing closure, even while the rescan is blocked", async () => {
  const canonical = await realpath(sessionPath);
  const project = () => client.getState().catalogue.projects.find(project => project.sessions.some(session => session.path === canonical));
  const saved = () => project()?.sessions.find(session => session.path === canonical);
  await expect.poll(saved).toMatchObject({ id: "one" });
  expect(saved()?.archivedAt).toBeUndefined();

  const scan = Promise.withResolvers<void>();
  const blockedScan = vi.fn(() => scan.promise);
  listAll = blockedScan;
  const archiveAtClosure: (number | undefined)[] = [];
  const unsubscribe = client.subscribe(({ inventory }) => {
    if (!inventory.length) archiveAtClosure.push(saved()?.archivedAt);
  });
  try {
    const result = await client.plugin(contract).archive({ projectPath: join(root, "project") });

    expect(result).toEqual({ closed: 1 });
    expect(client.getState().inventory).toEqual([]);
    expect(archiveAtClosure[0]).toEqual(expect.any(Number));
    expect(saved()?.archivedAt).toEqual(expect.any(Number));
    expect(project()?.sessions.find(session => session.id === "two")?.archivedAt).toBeUndefined();
    expect(project()?.sessionCount).toBe(1);
    await expect.poll(() => blockedScan.mock.calls.length).toBeGreaterThan(0);
  } finally {
    unsubscribe();
    scan.resolve();
  }
});
