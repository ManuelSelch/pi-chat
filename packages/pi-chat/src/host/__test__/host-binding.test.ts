import { createServer as createHttpServer } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";

const { listen, createServer } = vi.hoisted(() => ({ listen: vi.fn(), createServer: vi.fn() }));
vi.mock("@manuelselch/pi-server", () => ({
  createPiServer: async (options: unknown) => { createServer(options); return { httpServer: Object.assign(createHttpServer(), { listen }) }; },
  createFileLogger: () => ({ info: vi.fn(), error: vi.fn() }),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  vi.resetModules();
});

describe("server host binding", () => {
  it("registers the bundled host plugins and their opt-in defaults", async () => {
    vi.spyOn(process, "on").mockReturnValue(process);

    await import("../index.js");

    const options = createServer.mock.calls[0]![0];
    const entries = await Promise.all(options.pluginCatalog.map(async (entry: { load(): Promise<{ createPlugin(services: unknown): unknown }> }) => (await entry.load()).createPlugin({ getSession: vi.fn(), sessionKey: vi.fn(), readMessageImage: vi.fn() }))) as { plugin: { id: string }; rpcContracts: { id: string; version: number }[] }[];
    expect(entries).toHaveLength(11);
    expect(options.pluginCatalog.find((entry: { id: string }) => entry.id === "browser").defaultEnabled).toBe(true);
    for (const id of ["terminal", "follow-up-review"]) {
      expect(options.pluginCatalog.find((entry: { id: string }) => entry.id === id).defaultEnabled).toBe(false);
    }
    expect(entries.map(entry => entry.plugin)).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "browser", host: expect.any(Function) }),
      expect.objectContaining({ id: "file-opening", host: expect.any(Function) }),
      expect.objectContaining({ id: "folder-opening", host: expect.any(Function) }),
      expect.objectContaining({ id: "diff-viewer", host: expect.any(Function) }),
      expect.objectContaining({ id: "token-usage", host: expect.any(Function) }),
      expect.objectContaining({ id: "follow-up-review", host: expect.any(Function) }),
      expect.objectContaining({ id: "file-viewer", host: expect.any(Function) }),
      expect.objectContaining({ id: "attachments", host: expect.any(Function) }),
      expect.objectContaining({ id: "worktrees", host: expect.any(Function) }),
      expect.objectContaining({ id: "kaneo", host: expect.any(Function) }),
      expect.objectContaining({ id: "terminal", host: expect.any(Function) }),
    ]));
    expect(entries.flatMap(entry => entry.rpcContracts)).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "browser.previews", version: 1 }),
      expect.objectContaining({ id: "browser.project-widgets", version: 1 }),
      expect.objectContaining({ id: "file-opening", version: 1 }),
      expect.objectContaining({ id: "folder-opening", version: 1 }),
      expect.objectContaining({ id: "diff-viewer", version: 3 }),
      expect.objectContaining({ id: "token-usage", version: 1 }),
      expect.objectContaining({ id: "follow-up-review", version: 1 }),
      expect.objectContaining({ id: "file-viewer", version: 1 }),
      expect.objectContaining({ id: "attachments", version: 1 }),
      expect.objectContaining({ id: "worktrees", version: 1 }),
      expect.objectContaining({ id: "kaneo", version: 3 }),
      expect.objectContaining({ id: "terminal", version: 1 }),
    ]));
    expect(options.pluginPreferencesFile).toContain("plugins.json");
    expect(options.discoverPlugins).toEqual(expect.any(Function));
  });

  it.each([
    [undefined, "127.0.0.1"],
    ["0.0.0.0", "0.0.0.0"],
    ["192.168.1.10", "192.168.1.10"],
  ])("binds PI_CHAT_HOST=%s as %s", async (configured, expected) => {
    vi.stubEnv("PI_CHAT_HOST", configured);
    vi.stubEnv("PI_CHAT_PORT", "8788");
    vi.spyOn(process, "on").mockReturnValue(process);

    await import("../index.js");

    expect(listen).toHaveBeenCalledWith(8788, expected, expect.any(Function));
  });
});
