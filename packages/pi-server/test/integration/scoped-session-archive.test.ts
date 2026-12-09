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

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "scoped-archive-"));
  const project = join(root, "project");
  const sessions = join(root, "sessions");
  await mkdir(project, { recursive: true });
  await mkdir(sessions, { recursive: true });
  sessionPath = join(sessions, "one.jsonl");
  await writeFile(sessionPath, JSON.stringify({ type: "session", id: "one", cwd: project }) + "\n");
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
      lister: { listAll: async () => [{ path: sessionPath, id: "one", cwd: project, modified: new Date(), created: new Date(), messageCount: 1 }] },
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

test("a scoped archive closes sessions and republishes the catalogue with them marked archived", async () => {
  const canonical = await realpath(sessionPath);
  const archivedAt = () => client.getState().catalogue.projects.flatMap(project => project.sessions).find(session => session.path === canonical)?.archivedAt;
  await expect.poll(archivedAt).toBeUndefined();

  const result = await client.plugin(contract).archive({ projectPath: join(root, "project") });

  expect(result).toEqual({ closed: 1 });
  expect(client.getState().inventory).toEqual([]);
  await expect.poll(archivedAt).toBeDefined();
});
