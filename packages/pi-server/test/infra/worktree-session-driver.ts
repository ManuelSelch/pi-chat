import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAgentSessionFromServices, type AgentSession } from "@earendil-works/pi-coding-agent";
import { operationSchemas, type Result } from "@manuelselch/pi-sdk/protocol";
import { expect, vi } from "vitest";
import { createPiServer, type PiServer } from "../../src/index.js";
import { v2Socket } from "./v2-socket.js";

vi.mock("@earendil-works/pi-coding-agent", async importOriginal => ({
  ...await importOriginal<typeof import("@earendil-works/pi-coding-agent")>(),
  createAgentSessionFromServices: vi.fn(),
}));

export class WorktreeSessionDriver {
  private root!: string;
  private source!: string;
  private target!: string;
  private server?: PiServer;
  private wire!: Awaited<ReturnType<typeof v2Socket>>;
  private origin!: Result<"session.open">;

  async open() {
    this.root = await realpath(await mkdtemp(join(tmpdir(), "pi-chat-agent-worktrees-")));
    this.source = join(this.root, "source");
    this.target = join(this.root, "feature checkout");
    const agent = join(this.root, "agent");
    await mkdir(this.source);
    await mkdir(agent);
    const git = (...args: string[]) => execFileSync("git", ["-C", this.source, ...args], { stdio: "pipe" });
    git("init", "-b", "main");
    git("-c", "user.name=Pi Fixture", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "commit", "--allow-empty", "-m", "initial");
    git("worktree", "add", "--detach", this.target);
    await mkdir(join(this.target, ".pi", "prompts"), { recursive: true });
    await writeFile(join(this.target, ".pi", "prompts", "fixture-review.md"), "Review fixture PR $1 only.\n");
    await writeFile(join(agent, "settings.json"), JSON.stringify({ cacheWarming: "off", compaction: { enabled: false } }));
    vi.stubEnv("PI_CODING_AGENT_DIR", agent);
    const create = (await vi.importActual<typeof import("@earendil-works/pi-coding-agent")>("@earendil-works/pi-coding-agent")).createAgentSessionFromServices;
    vi.mocked(createAgentSessionFromServices).mockImplementation(async options => {
      const runtime = await create(options);
      await this.stubModel(runtime.session);
      return runtime;
    });
    this.server = await createPiServer({ worktreeSessionTools: true, catalogue: { homeDirectory: null, sessionsDirectory: join(agent, "sessions"), metadataFile: join(agent, "projects.json") } });
    this.server.httpServer.listen(0, "127.0.0.1");
    await once(this.server.httpServer, "listening");
    this.wire = await v2Socket(this.server);
    await this.wire.initialize();
    this.wire.send("session.create", "open", { projectPath: this.source });
    const opened = await this.wire.response("open");
    if (!opened.ok) throw new Error(opened.error.message);
    this.origin = operationSchemas["session.create"].result.parse(opened.result);
  }

  async discussFeature() {
    this.wire.send("message.send", "planning", { message: "Planning detail to preserve" }, this.origin.snapshot.sessionId);
    await this.waitForTurn("planning");
  }

  async requestSessionMove() { await this.approve("move", "Move to the worktree"); }
  async requestPrReview() {
    await this.approve("review", "Review PR #42 in a separate session");
    await this.waitForTurn("review");
  }

  async requestInvalidSessionMove() {
    this.wire.send("message.send", "invalid-move", { message: "Move to a non-worktree folder" }, this.origin.snapshot.sessionId);
    await this.waitForTurn("invalid-move");
  }

  private async approve(id: string, message: string) {
    this.wire.send("message.send", id, { message }, this.origin.snapshot.sessionId);
    const pending = await this.wire.wait(frame => frame.type === "event" && frame.event === "prompt.list.changed" && frame.sessionId === this.origin.snapshot.sessionId && frame.data.prompts.some(prompt => prompt.kind === "confirm"));
    if (pending.type !== "event" || pending.event !== "prompt.list.changed") throw new Error("Expected a confirmation");
    const confirm = pending.data.prompts.find(prompt => prompt.kind === "confirm")!;
    this.wire.send("prompt.answer", "approve", { promptId: confirm.id, result: { cancelled: false, value: true } }, this.origin.snapshot.sessionId);
    expect(await this.wire.response("approve")).toMatchObject({ ok: true });
  }

  async shouldContinuePlanningInWorktree() {
    const event = await this.wire.wait(frame => frame.type === "event" && frame.event === "session.replaced");
    if (event.type !== "event" || event.event !== "session.replaced") throw new Error("Expected session replacement");
    expect(event.data).toMatchObject({ previousSessionId: this.origin.snapshot.sessionId, snapshot: { projectPath: this.target } });
    expect(JSON.stringify(event.data.snapshot)).toContain("Planning detail to preserve");
    const sessionId = event.data.snapshot.sessionId;
    this.wire.send("message.send", "continued", { message: "Where are we now?" }, sessionId);
    await this.wire.wait(frame => frame.type === "event" && frame.event === "message.finalized" && frame.sessionId === sessionId && frame.data.message.text === `Working directory: ${this.target}`);
  }

  shouldRejectNonWorktreeDestination() {
    expect(this.wire.messages).toContainEqual(expect.objectContaining({ event: "tool.updated", data: expect.objectContaining({ tool: expect.objectContaining({ status: "error", outputText: expect.stringContaining("existing linked worktree") }) }) }));
    expect(this.wire.messages.some(frame => frame.type === "event" && frame.event === "session.replaced")).toBe(false);
    expect(this.wire.messages.some(frame => frame.type === "event" && frame.event === "prompt.list.changed" && frame.data.prompts.length > 0)).toBe(false);
  }

  async shouldRunSeparatePrReview() {
    const event = await this.wire.wait(frame => frame.type === "event" && frame.event === "message.finalized" && frame.sessionId !== this.origin.snapshot.sessionId && frame.data.message.role === "user" && frame.data.message.text.trim() === "Review fixture PR 42 only.");
    if (event.type !== "event" || event.event !== "message.finalized") throw new Error("Expected a review prompt");
    this.wire.send("session.snapshot", "review-snapshot", {}, event.sessionId);
    const snapshot = await this.wire.response("review-snapshot");
    expect(snapshot).toMatchObject({ ok: true, result: { projectPath: this.target } });
    expect(JSON.stringify(snapshot)).not.toContain("Planning detail to preserve");
    this.wire.send("session.list", "inventory");
    expect(await this.wire.response("inventory")).toMatchObject({ ok: true, result: { sessions: expect.arrayContaining([expect.objectContaining({ sessionId: this.origin.snapshot.sessionId }), expect.objectContaining({ sessionId: event.sessionId })]) } });
  }

  async dispose() {
    try { await this.server?.close(); }
    finally {
      vi.mocked(createAgentSessionFromServices).mockReset();
      vi.unstubAllEnvs();
      if (this.root) await rm(this.root, { recursive: true, force: true });
    }
  }

  private async waitForTurn(requestId: string) {
    await this.wire.wait(frame => frame.type === "event" && frame.event === "operation.finished" && frame.data.requestId === requestId && frame.data.outcome === "completed");
  }

  private async stubModel(session: AgentSession) {
    const model = session.modelRuntime.getModel("anthropic", "claude-sonnet-4-6")!;
    await session.modelRuntime.setRuntimeApiKey("anthropic", "test-no-network");
    session.agent.state.model = model;
    session.agent.streamFunction = async (_model, context) => {
      const last = context.messages.at(-1);
      const user = last?.role === "user" && Array.isArray(last.content) ? last.content.find(part => part.type === "text")?.text : undefined;
      const invalid = user === "Move to a non-worktree folder";
      const tool = invalid || user === "Move to the worktree" ? "worktree_move_session" : user === "Review PR #42 in a separate session" ? "worktree_start_session" : undefined;
      const message = {
        role: "assistant" as const,
        content: tool ? [{ type: "toolCall" as const, id: `call-${tool}`, name: tool, arguments: { path: invalid ? join(this.root, "agent") : this.target, ...(tool === "worktree_start_session" ? { kickoff: "/fixture-review 42" } : {}) } }]
          : [{ type: "text" as const, text: `Working directory: ${session.sessionManager.getCwd()}` }],
        api: model.api, provider: model.provider, model: model.id,
        usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
        stopReason: tool ? "toolUse" as const : "stop" as const, timestamp: Date.now(),
      };
      return {
        async *[Symbol.asyncIterator]() { yield { type: "done" as const, reason: message.stopReason, message }; },
        result: async () => message,
      } as unknown as Awaited<ReturnType<typeof session.agent.streamFunction>>;
    };
  }
}
