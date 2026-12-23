import { describe, expect, it, vi } from "vitest";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { createWorktreeSessionTools } from "../session-tools.js";

type Tool = { execute(id: string, params: Record<string, string>, signal: AbortSignal | undefined, update: undefined, ctx: ExtensionContext): Promise<unknown> };

function setup(approved = true) {
  const tools = new Map<string, Tool>();
  const handlers = new Map<string, (event: { aborted: boolean }, ctx: ExtensionContext) => void>();
  const resolveTarget = vi.fn(async () => "/repo-feature");
  const move = vi.fn();
  const start = vi.fn(async () => "review-id");
  const confirm = vi.fn(async () => approved);
  const ctx = { cwd: "/repo", sessionManager: { getSessionId: () => "source-id" }, hasUI: true, ui: { confirm } } as unknown as ExtensionContext;
  const activation = new AbortController();
  createWorktreeSessionTools(resolveTarget)({
    on: (event: string, handler: never) => { handlers.set(event, handler); },
    registerTool: (tool: Tool & { name: string }) => { tools.set(tool.name, tool); },
  } as unknown as ExtensionAPI, { signal: activation.signal, viewSessionId: () => undefined, relocateWhenIdle: move, startSession: start });
  return {
    resolveTarget, move, start, confirm, disable: () => activation.abort(),
    call: (tool: string, params: Record<string, string>) => tools.get(tool)!.execute("call", params, undefined, undefined, ctx),
    settle: (aborted = false) => handlers.get("agent_settled")!({ aborted }, ctx),
  };
}

describe("agent worktree session tools", () => {
  it("requests a move once, only after the agent settles", async () => {
    const driver = setup();
    const result = await driver.call("worktree_move_session", { path: "../repo-feature" });

    expect(driver.resolveTarget).toHaveBeenCalledWith("/repo", "../repo-feature");
    expect(driver.confirm).toHaveBeenCalledWith(expect.any(String), expect.stringContaining("/repo-feature"));
    expect(result).toMatchObject({ terminate: true });
    expect(driver.move).not.toHaveBeenCalled();

    driver.settle();
    driver.settle();

    expect(driver.move).toHaveBeenCalledExactlyOnceWith("source-id", expect.any(Function));
    await expect(driver.move.mock.calls[0]![1]()).resolves.toBe("/repo-feature");
    expect(driver.resolveTarget).toHaveBeenLastCalledWith("/repo", "/repo-feature");
  });

  it("drops an approved move when the run is aborted", async () => {
    const driver = setup();
    await driver.call("worktree_move_session", { path: "../repo-feature" });

    driver.settle(true);
    driver.settle();

    expect(driver.move).not.toHaveBeenCalled();
  });

  it("drops a confirmed move when the activation ends before settlement", async () => {
    const driver = setup();
    await driver.call("worktree_move_session", { path: "../repo-feature" });

    driver.disable();
    driver.settle();

    expect(driver.move).not.toHaveBeenCalled();
  });

  it("starts a separate session with the confirmed review command", async () => {
    const driver = setup();
    const kickoff = "/skill:review PR #42";

    const result = await driver.call("worktree_start_session", { path: "../repo-feature", kickoff });

    expect(driver.confirm).toHaveBeenCalledWith(expect.any(String), expect.stringContaining(kickoff));
    expect(driver.start).toHaveBeenCalledExactlyOnceWith("source-id", "/repo-feature", kickoff);
    expect(driver.move).not.toHaveBeenCalled();
    expect(result).toMatchObject({ details: { sessionId: "review-id", projectPath: "/repo-feature" } });
  });

  it("does not switch or start if the user declines", async () => {
    const driver = setup(false);
    await driver.call("worktree_move_session", { path: "../repo-feature" });
    await driver.call("worktree_start_session", { path: "../repo-feature", kickoff: "Review PR #42" });
    driver.settle();

    expect(driver.move).not.toHaveBeenCalled();
    expect(driver.start).not.toHaveBeenCalled();
  });

  it("rejects shell input rather than dispatching it as a kickoff", async () => {
    const driver = setup();

    await expect(driver.call("worktree_start_session", { path: "../repo-feature", kickoff: " !echo shell" })).rejects.toThrow(/shell/i);

    expect(driver.confirm).not.toHaveBeenCalled();
    expect(driver.start).not.toHaveBeenCalled();
  });
});
