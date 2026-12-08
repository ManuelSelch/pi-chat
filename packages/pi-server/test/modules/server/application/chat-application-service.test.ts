import { homedir, tmpdir } from "node:os";
import { mkdtemp, writeFile, symlink, rm } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ChatApplicationService, SessionBusyError } from "../../../../src/application/chat-application-service.js";
import { FakeRuntimeAdapter } from "../../../infra/fake-runtime-adapter.js";

function service(archiveSpy = vi.fn(async () => {})) {
  const runtime = new FakeRuntimeAdapter();
  const newSessionSpy = vi.fn(async () => new FakeRuntimeAdapter());
  const factory = {
    continueProject: async () => new FakeRuntimeAdapter(),
    openSession: async () => new FakeRuntimeAdapter(),
    newSession: newSessionSpy,
  };
  const projectSessions = { catalogue: async () => ({ projects: [] }), rememberProject: vi.fn(async () => {}), archive: archiveSpy } as any;
  return { chat: new ChatApplicationService(runtime, factory, projectSessions), runtime, archiveSpy, newSessionSpy };
}

describe("convergent history opening", () => {
  it("opens one runtime for concurrent canonical and symlink paths", async () => {
    const folder = await mkdtemp(join(tmpdir(), "pi-open-"));
    try {
      const path = join(folder, "history.jsonl"); const link = join(folder, "link.jsonl");
      await writeFile(path, ""); await symlink(path, link);
      let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
      const openSession = vi.fn(async () => { await gate; return new FakeRuntimeAdapter("loaded"); });
      const chat = new ChatApplicationService(undefined, { openSession, continueProject: vi.fn(), newSession: vi.fn() });
      const first = chat.openSession(path); const second = chat.openSession(link);
      release(); expect(await first).toBe(await second); expect(openSession).toHaveBeenCalledOnce(); await chat.dispose();
    } finally { await rm(folder, { recursive: true, force: true }); }
  });
});

describe("command argument completion", () => {
  it("uses the named session even when another tab is focused", async () => {
    const first = new FakeRuntimeAdapter("first");
    const second = new FakeRuntimeAdapter("second");
    const completeFirst = vi.spyOn(first, "completeCommandArguments").mockResolvedValue([{ value: "first-value", label: "First" }]);
    const completeSecond = vi.spyOn(second, "completeCommandArguments");
    const chat = new ChatApplicationService(first, {
      continueProject: async () => second, openSession: async () => second, newSession: async () => second,
    });
    await chat.openSession("second.jsonl");
    expect(chat.openSessionIds()).toContain("second");
    expect(await chat.completeCommandArguments("first", "deploy", "st")).toEqual([{ value: "first-value", label: "First" }]);
    expect(completeFirst).toHaveBeenCalledWith("deploy", "st");
    expect(completeSecond).not.toHaveBeenCalled();
    await chat.dispose();
  });
});

describe("archiving closed sessions", () => {
  it("archives a session that no tab holds without closing another tab", async () => {
    const { chat, archiveSpy } = service();
    await chat.archiveSession("/sessions/project/other.jsonl", true);
    expect(archiveSpy).toHaveBeenCalledWith("/sessions/project/other.jsonl", true);
    expect(chat.openSessionIds()).toHaveLength(1);
  });
});

describe("startup home", () => {
  it("can start without a visible session tab", async () => {
    const factory = {
      continueProject: async () => new FakeRuntimeAdapter(),
      openSession: async () => new FakeRuntimeAdapter(),
      newSession: async () => new FakeRuntimeAdapter(),
    };
    const projectSessions = { catalogue: async () => ({ projects: [] }), delete: vi.fn() } as any;
    const chat = new ChatApplicationService(undefined, factory, projectSessions);

    expect(chat.openSessionIds()).toEqual([]);
    expect(chat.openSessionIds()).toEqual([]);
    await expect(chat.currentCatalogue()).resolves.toEqual({ projects: [] });
  });
});

describe("closing the last tab", () => {
  it("leaves no session open", async () => {
    const { chat } = service();
    const only = chat.openSessionIds()[0]!;

    await chat.closeTab(only);

    expect(chat.openSessionIds()).toEqual([]);
    expect(chat.openSessionIds()).toEqual([]);
  });

  it("still serves a catalogue with nothing open, for the home screen", async () => {
    const { chat } = service();
    await chat.closeTab(chat.openSessionIds()[0]!);

    await expect(chat.currentCatalogue()).resolves.toEqual({ projects: [] });
  });

  it("opens a default home-directory session when none is open", async () => {
    const { chat, newSessionSpy } = service();
    await chat.closeTab(chat.openSessionIds()[0]!);

    await chat.newSession();

    expect(newSessionSpy).toHaveBeenCalledWith(homedir());
    expect(chat.openSessionIds()).toHaveLength(1);
  });

  it("opens a session from the home screen", async () => {
    const { chat } = service();
    await chat.closeTab(chat.openSessionIds()[0]!);

    await chat.openSession("/sessions/project/other.jsonl");

    expect(chat.openSessionIds()).toHaveLength(1);
  });
});

describe("relocating a session", () => {
  function relocatable() {
    const runtime = new FakeRuntimeAdapter("source");
    const factory = {
      continueProject: async () => new FakeRuntimeAdapter(), openSession: async () => new FakeRuntimeAdapter(), newSession: async () => new FakeRuntimeAdapter(),
    };
    const projectSessions = { catalogue: async () => ({ projects: [] }), rememberProject: vi.fn(async () => {}), archive: vi.fn(async () => {}) } as any;
    return { chat: new ChatApplicationService(runtime, factory, projectSessions), runtime };
  }

  it("continues the conversation in another checkout and rekeys the runtime", async () => {
    const { chat, runtime } = relocatable();

    const next = await chat.relocateSession("source", "/worktrees/feature");

    expect(next).toBe("source-moved");
    expect(chat.openSessionIds()).toEqual(["source-moved"]);
    expect(chat.getSession("source-moved").projectPath).toBe("/worktrees/feature");
    expect(runtime.snapshot().messages).toEqual([]);
    await chat.dispose();
  });

  it("refuses a running session without moving it or stopping the turn", async () => {
    const { chat, runtime } = relocatable();
    const move = vi.spyOn(runtime, "moveToProject");
    vi.spyOn(runtime, "snapshot").mockReturnValue({ ...runtime.snapshot(), isStreaming: true });

    await expect(chat.relocateSession("source", "/worktrees/feature")).rejects.toBeInstanceOf(SessionBusyError);

    expect(move).not.toHaveBeenCalled();
    expect(chat.openSessionIds()).toEqual(["source"]);
    await chat.dispose();
  });
});

describe("/reload", () => {
  function reloadable() {
    const runtime = new FakeRuntimeAdapter();
    const replacement = new FakeRuntimeAdapter();
    const openSession = vi.fn(async () => replacement);
    const reload = vi.spyOn(runtime, "reload");
    const factory = {
      continueProject: async () => new FakeRuntimeAdapter(),
      openSession,
      newSession: async () => new FakeRuntimeAdapter(),
    };
    const projectSessions = { catalogue: async () => ({ projects: [] }), delete: vi.fn() } as any;
    return { chat: new ChatApplicationService(runtime, factory, projectSessions), runtime, replacement, openSession, reload };
  }

  it("uses native reload without reopening or disposing the runtime", async () => {
    const { chat, runtime, openSession } = reloadable();
    const reload = vi.fn(async () => {});
    Object.assign(runtime, { reload });
    const dispose = vi.spyOn(runtime, "dispose");
    await chat.prompt(chat.openSessionIds()[0]!, "/reload");
    expect(reload).toHaveBeenCalledOnce();
    expect(openSession).not.toHaveBeenCalled();
    expect(dispose).not.toHaveBeenCalled();
  });

  it("keeps the tab if native reload fails", async () => {
    const { chat, runtime, openSession, reload } = reloadable();
    const disposed = vi.spyOn(runtime, "dispose");
    reload.mockRejectedValueOnce(new Error("Reload failed"));
    await expect(chat.prompt(chat.openSessionIds()[0]!, "/reload")).rejects.toThrow("Reload failed");
    expect(openSession).not.toHaveBeenCalled();
    expect(disposed).not.toHaveBeenCalled();
  });

  it("is offered as a command on every session", async () => {
    const { chat } = reloadable();

    const snapshot = await chat.snapshot();

    expect(snapshot.actions.commands.map((command) => command.name)).toContain("reload");
  });

  it("keeps the same runtime and tab", async () => {
    const { chat, runtime, replacement, openSession } = reloadable();
    const sessionId = chat.openSessionIds()[0]!;
    const disposed = vi.spyOn(runtime, "dispose");
    const notices: string[] = [];
    chat.subscribe((_sessionId, event) => { if (event.type === "notification") notices.push(event.message); });

    await chat.prompt(sessionId, "before reload");
    const messages = runtime.snapshot().messages;
    await chat.prompt(sessionId, "/reload");

    expect(runtime.snapshot().messages).toEqual(messages);
    expect(openSession).not.toHaveBeenCalled();
    expect(disposed).not.toHaveBeenCalled();
    expect(chat.openSessionIds()).toHaveLength(1);
    expect(chat.openSessionIds()).toContain(sessionId);
    expect(notices.some((message) => /reloaded/i.test(message))).toBe(true);

    // Later prompts still reach the existing runtime.
    await chat.prompt(sessionId, "hello");
    expect(runtime.snapshot().messages.some((message) => message.role === "user")).toBe(true);
    expect(replacement.snapshot().messages).toHaveLength(0);
  });

  it("delegates reload while a prompt is still running", async () => {
    const { chat, runtime, openSession, reload } = reloadable();
    vi.spyOn(runtime, "snapshot").mockReturnValue({ ...runtime.snapshot(), isStreaming: true });
    let finish!: () => void;
    vi.spyOn(runtime, "prompt").mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    const sessionId = chat.openSessionIds()[0]!;
    const run = chat.prompt(sessionId, "Start");
    try {
      await chat.prompt(sessionId, "/reload");
      expect(openSession).not.toHaveBeenCalled();
      expect(reload).toHaveBeenCalledOnce();
    } finally {
      finish();
      await run;
    }
  });

  it("reloads a session that has no file on disk", async () => {
    const { chat, runtime, reload } = reloadable();
    const { sessionPath: _dropped, ...withoutFile } = runtime.snapshot();
    vi.spyOn(runtime, "snapshot").mockReturnValue(withoutFile as any);

    await chat.prompt(chat.openSessionIds()[0]!, "/reload");
    expect(reload).toHaveBeenCalledOnce();
  });

  it("leaves an extension's own /reload to the session", async () => {
    const { chat, runtime, openSession } = reloadable();
    const base = runtime.snapshot();
    vi.spyOn(runtime, "snapshot").mockReturnValue({
      ...base,
      actions: { ...base.actions, commands: [{ name: "reload", description: "An extension's own" }] },
    });
    const prompted = vi.spyOn(runtime, "prompt");

    await chat.prompt(chat.openSessionIds()[0]!, "/reload");

    expect(prompted).toHaveBeenCalledWith("/reload");
    expect(openSession).not.toHaveBeenCalled();
  });
});
