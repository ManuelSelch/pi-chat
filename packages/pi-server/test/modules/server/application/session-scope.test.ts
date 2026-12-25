import { tmpdir } from "node:os";
import { mkdtemp, mkdir, writeFile, realpath, rm, symlink } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatApplicationService, SessionBusyError } from "../../../../src/application/chat-application-service.js";
import { ProjectSessionService } from "../../../../src/projects/project-session-service.js";
import { ProjectMetadataStore } from "../../../../src/projects/project-metadata-store.js";
import { FakeRuntimeAdapter } from "../../../infra/fake-runtime-adapter.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const folders: string[] = [];
afterEach(async () => { await Promise.all(folders.splice(0).map(path => rm(path, { recursive: true, force: true }))); });

async function setup(saved = false) {
  const folder = await mkdtemp(join(tmpdir(), "session-scope-"));
  folders.push(folder);
  const project = join(folder, "project");
  const other = join(folder, "other");
  const root = join(folder, "sessions");
  await Promise.all([project, other, root].map(path => mkdir(path)));
  const path = join(root, "history.jsonl");
  if (saved) await writeFile(path, JSON.stringify({ type: "session", id: "one", cwd: project }) + "\n");
  const runtime = new FakeRuntimeAdapter("one");
  const snapshot = runtime.snapshot.bind(runtime);
  vi.spyOn(runtime, "snapshot").mockImplementation(() => ({ ...snapshot(), projectPath: project, sessionPath: path }));
  const metadata = new ProjectMetadataStore(join(folder, "metadata.json"));
  const projects = new ProjectSessionService(undefined, root, { forDirectory: async () => undefined }, metadata, null);
  const factory = { newSession: vi.fn(async () => new FakeRuntimeAdapter("two")), openSession: vi.fn(async () => runtime), continueProject: vi.fn() };
  const chat = new ChatApplicationService(runtime, factory, projects);
  return { chat, runtime, factory, metadata, project, other, path, projects };
}

describe("scoped session lifecycle", () => {
  it("reserves canonical paths and rejects mutations while unrelated scopes stay usable", async () => {
    const { chat, project, other, path } = await setup();
    const link = join(project, "../alias");
    await symlink(project, link);
    expect(chat.getSessions([link]).map(session => session.sessionId)).toEqual(["one"]);
    await chat.withSessionScope([link], async scope => {
      expect(scope.sessions[0]?.status).toBe("idle");
      for (const action of [
        () => chat.prompt("one", "hello"), () => chat.prompt("one", "!pwd"),
        () => chat.reloadSession("one"), () => chat.closeTab("one"),
        () => chat.relocateSession("one", other), () => chat.newSession(project),
        () => chat.openSession(path), () => chat.archiveSession(path, true),
        () => chat.runFeature({ sessionId: "one", featureId: "session.compact" } as any),
        () => chat.withSessionScope([project], async () => {}),
      ]) await expect(action()).rejects.toBeInstanceOf(SessionBusyError);
      await expect(chat.withSessionScope([other], async nested => nested.sessions)).resolves.toEqual([]);
      await expect(scope.archiveAndClose(["foreign"], async () => {})).rejects.toThrow("Session does not belong to this scope.");
    });
    await expect(chat.prompt("one", "hello")).resolves.toBe("one");
  });

  it("reserves descendant projects for a worktree operation without affecting sibling directories", async () => {
    const { chat, runtime, project, other } = await setup();
    const child = join(project, "nested");
    await mkdir(child);
    const snapshot = runtime.snapshot();
    vi.mocked(runtime.snapshot).mockReturnValue({ ...snapshot, projectPath: child });
    expect(chat.getSessions([project])).toEqual([]);
    const options = { includeDescendants: true };
    expect(chat.getSessions([project], options).map(session => session.sessionId)).toEqual(["one"]);
    await chat.withSessionScope([project], async scope => {
      expect(scope.sessions.map(session => session.sessionId)).toEqual(["one"]);
      await expect(chat.newSession(child)).rejects.toBeInstanceOf(SessionBusyError);
      await expect(chat.relocateSession("one", other)).rejects.toBeInstanceOf(SessionBusyError);
      await expect(chat.withSessionScope([child], async () => {})).rejects.toBeInstanceOf(SessionBusyError);
      await expect(chat.withSessionScope([other], async nested => nested.sessions)).resolves.toEqual([]);
    }, options);
    await chat.withSessionScope([child], async () => {
      await expect(chat.withSessionScope([project], async () => {}, options)).rejects.toBeInstanceOf(SessionBusyError);
    });
  });

  it("rejects streaming, blocked, pending prompts and reload mutations", async () => {
    const { chat, runtime, project } = await setup();
    const snapshot = runtime.snapshot();
    vi.mocked(runtime.snapshot).mockReturnValueOnce({ ...snapshot, isStreaming: true });
    await expect(chat.withSessionScope([project], async () => {})).rejects.toBeInstanceOf(SessionBusyError);
    vi.mocked(runtime.snapshot).mockReturnValueOnce({ ...snapshot, prompts: [{ id: "question" }] as any });
    await expect(chat.withSessionScope([project], async () => {})).rejects.toBeInstanceOf(SessionBusyError);
    const gate = deferred();
    vi.spyOn(runtime, "prompt").mockImplementation(() => gate.promise);
    const prompt = chat.prompt("one", "pending");
    await expect(chat.withSessionScope([project], async () => {})).rejects.toBeInstanceOf(SessionBusyError);
    gate.resolve(); await prompt;
    const reloadGate = deferred();
    vi.spyOn(runtime, "reload").mockImplementation(() => reloadGate.promise);
    const reload = chat.reloadSession("one");
    await expect(chat.withSessionScope([project], async () => {})).rejects.toBeInstanceOf(SessionBusyError);
    reloadGate.resolve(); await reload;
  });

  it("prevents late opening admission even after a reserved operation completes", async () => {
    const { chat, runtime, project, factory } = await setup();
    const gate = deferred();
    factory.openSession.mockImplementation(async () => { await gate.promise; return runtime; });
    const dispose = vi.spyOn(runtime, "dispose");
    const opening = chat.openSession("another.jsonl");
    await chat.withSessionScope([project], async () => {});
    gate.resolve();
    await expect(opening).rejects.toBeInstanceOf(SessionBusyError);
    expect(dispose).toHaveBeenCalledOnce();
  });

  it("rejects scope entry during asynchronous creation and relocation into its path", async () => {
    const { chat, runtime, project, other, factory } = await setup();
    const gate = deferred();
    factory.newSession.mockImplementation(async () => { await gate.promise; return new FakeRuntimeAdapter("created"); });
    const creating = chat.newSession(other);
    await expect(chat.withSessionScope([other], async () => {})).rejects.toBeInstanceOf(SessionBusyError);
    gate.resolve(); await creating;
    const moveGate = deferred();
    vi.spyOn(runtime, "moveToProject").mockImplementation(() => moveGate.promise);
    const moving = chat.relocateSession("one", other);
    await expect(chat.withSessionScope([other], async () => {})).rejects.toBeInstanceOf(SessionBusyError);
    await expect(chat.withSessionScope([project], async () => {})).rejects.toBeInstanceOf(SessionBusyError);
    moveGate.resolve(); await moving;
  });

  it("does not apply an approved relocation if its plugin stops during destination validation", async () => {
    const { chat, runtime, other } = await setup();
    const activation = new AbortController();
    const entered = deferred();
    const validation = deferred();
    const move = vi.spyOn(runtime, "moveToProject");
    chat.queueSessionRelocation("one", async () => {
      entered.resolve();
      await validation.promise;
      return other;
    }, activation.signal);
    await entered.promise;

    activation.abort();
    validation.resolve();
    await new Promise<void>(resolve => setImmediate(resolve));

    expect(move).not.toHaveBeenCalled();
    expect(chat.openSessionIds()).toEqual(["one"]);
  });

  it("archives saved history before action and closes only after success", async () => {
    const { chat, project, metadata, path } = await setup(true);
    const result = await chat.withSessionScope([project], scope => scope.archiveAndClose(["one"], async () => {
      expect((await metadata.read()).archives[0]?.path).toBe(await realpath(path));
      expect(chat.openSessionIds()).toEqual(["one"]);
      return 42;
    }));
    expect(result).toBe(42);
    expect(chat.openSessionIds()).toEqual([]);
  });

  it("restores exact prior archive state on callback failure without losing unrelated writes", async () => {
    const { chat, project, metadata, path } = await setup(true);
    await metadata.archive({ path, id: "one", cwd: project, branch: "prior" }, true);
    const before = (await metadata.read()).archives;
    await expect(chat.withSessionScope([project], scope => scope.archiveAndClose(["one"], async () => {
      await metadata.removeProject("unrelated");
      throw new Error("action failed");
    }))).rejects.toThrow("action failed");
    expect((await metadata.read()).archives).toEqual(before);
    expect((await metadata.read()).removedProjects).toEqual(["unrelated"]);
    expect(chat.openSessionIds()).toEqual(["one"]);
    await chat.prompt("one", "/fake");
  });

  it("rolls newly prepared metadata back on failure", async () => {
    const { chat, project, metadata } = await setup(true);
    await expect(chat.withSessionScope([project], scope => scope.archiveAndClose(["one"], async () => { throw new Error("failed"); }))).rejects.toThrow("failed");
    expect((await metadata.read()).archives).toEqual([]);
    expect(chat.openSessionIds()).toEqual(["one"]);
  });

  it("does not run action or close sessions when persistence fails", async () => {
    const { chat, project, metadata } = await setup(true);
    await writeFile(metadata.path, "malformed");
    const action = vi.fn(async () => {});
    await expect(chat.withSessionScope([project], scope => scope.archiveAndClose(["one"], action))).rejects.toThrow("Pi Chat project metadata is malformed or unsupported.");
    expect(action).not.toHaveBeenCalled();
    expect(chat.openSessionIds()).toEqual(["one"]);
    await expect(chat.prompt("one", "/fake")).resolves.toBe("one");
  });

  it("closes unwritten runtimes without creating archive metadata", async () => {
    const { chat, project, metadata } = await setup();
    await chat.withSessionScope([project], scope => scope.archiveAndClose(["one"], async () => {}));
    expect((await metadata.read()).archives).toEqual([]);
    expect(chat.openSessionIds()).toEqual([]);
  });
});
