import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatApplicationService } from "../../../../src/application/chat-application-service.js";
import { ServerPublisher } from "../../../../src/transport/server-publisher.js";
import { executeOperation } from "../../../../src/transport/command-handler.js";
import { ProjectSessionService } from "../../../../src/projects/project-session-service.js";
import { ProjectMetadataStore } from "../../../../src/projects/project-metadata-store.js";
import { FakeRuntimeAdapter } from "../../../infra/fake-runtime-adapter.js";

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });

async function setup(useSessionAlias = false) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "pi-chat-refresh-"))); roots.push(root);
  const sessionsRoot = join(root, "sessions"); const cwd = join(root, "project");
  await mkdir(sessionsRoot); await mkdir(cwd);
  const path = join(sessionsRoot, "one.jsonl");
  await writeFile(path, JSON.stringify({ type: "session", version: 3, id: "one", cwd, timestamp: new Date(0).toISOString() }) + "\n");
  const alias = join(root, "alias.jsonl");
  if (useSessionAlias) await symlink(path, alias, "file");
  const metadata = new ProjectMetadataStore(join(root, "metadata.json"));
  const lister = { listAll: vi.fn(async () => [{ path, id: "one", cwd, created: new Date(0), modified: new Date(1), messageCount: 1, firstMessage: "Hello" }]) };
  const discovery = { forDirectory: vi.fn(async () => undefined) };
  const service = new ProjectSessionService(lister, sessionsRoot, discovery, metadata, "");
  const runtime = (id: string) => {
    const adapter = new FakeRuntimeAdapter(id);
    const snapshot = { ...adapter.snapshot(), projectPath: cwd, ...(useSessionAlias ? { sessionPath: alias } : {}) };
    vi.spyOn(adapter, "snapshot").mockReturnValue(snapshot);
    return adapter;
  };
  const chat = new ChatApplicationService(runtime("fake-session"), {
    continueProject: vi.fn(),
    newSession: vi.fn(async () => runtime("created")),
    openSession: vi.fn(async () => runtime("opened")),
  }, service);
  const publisher = new ServerPublisher(chat, () => {});
  return { path, cwd, lister, discovery, chat, publisher };
}

async function settle(execution: Awaited<ReturnType<typeof executeOperation>>): Promise<void> {
  if (execution.kind === "completed") await execution.afterResponse?.();
  else await execution.run();
}

describe("catalogue refresh mode after v2 mutations", () => {
  it("archives a session without rescanning sessions or rediscovering worktrees", async () => {
    const { path, lister, discovery, chat, publisher } = await setup();
    await chat.currentCatalogue(); lister.listAll.mockClear(); discovery.forDirectory.mockClear();
    await settle(await executeOperation({ version: 2, type: "request", requestId: "r", method: "session.archive", params: { path, archived: true } }, chat, publisher));
    expect(lister.listAll).not.toHaveBeenCalled();
    expect(discovery.forDirectory).not.toHaveBeenCalled();
    expect(publisher.projects().catalogue.projects[0]!.sessionCount).toBe(0);
    expect(publisher.projects().catalogue.projects[0]!.sessions[0]!.archivedAt).toEqual(expect.any(Number));
    await chat.dispose();
  });

  it("publishes one session path for live and saved history, and archives both through it", async () => {
    const { path, chat, publisher } = await setup(true);
    await publisher.refreshProjects();
    const live = publisher.inventory().sessions[0]!;
    const saved = publisher.projects().catalogue.projects[0]!.sessions[0]!;
    expect(live.sessionPath).toBe(saved.path);
    expect(live.sessionPath).toBe(path);
    expect((await publisher.prepareSnapshot(live.sessionId))().sessionPath).toBe(path);

    await settle(await executeOperation({ version: 2, type: "request", requestId: "r", method: "session.archive", params: { path: live.sessionPath!, archived: true } }, chat, publisher));

    expect(publisher.inventory().sessions).toEqual([]);
    expect(publisher.projects().catalogue.projects[0]!.sessions[0]!.archivedAt).toEqual(expect.any(Number));
    await chat.dispose();
  });

  it("removes a project without rescanning sessions or rediscovering worktrees", async () => {
    const { cwd, lister, discovery, chat, publisher } = await setup();
    await chat.currentCatalogue(); lister.listAll.mockClear(); discovery.forDirectory.mockClear();
    await settle(await executeOperation({ version: 2, type: "request", requestId: "r", method: "project.remove", params: { path: cwd } }, chat, publisher));
    expect(lister.listAll).not.toHaveBeenCalled();
    expect(discovery.forDirectory).not.toHaveBeenCalled();
    expect(publisher.projects().catalogue.projects).toEqual([]);
    await chat.dispose();
  });

  it("still performs a full scan when opening a session", async () => {
    const { path, lister, discovery, chat, publisher } = await setup();
    await chat.currentCatalogue(); lister.listAll.mockClear(); discovery.forDirectory.mockClear();
    await settle(await executeOperation({ version: 2, type: "request", requestId: "r", method: "session.open", params: { sessionPath: path } }, chat, publisher));
    await vi.waitFor(() => expect(publisher.projects().revision).toBe(2));
    expect(lister.listAll).toHaveBeenCalledOnce();
    // One targeted checkout lookup, then the independent history reconciliation.
    expect(discovery.forDirectory).toHaveBeenCalledTimes(2);
    await chat.dispose();
  });
});
