import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rm } from "node:fs/promises";
import assert from "node:assert/strict";
import { createPluginManager, type PluginManager } from "@manuelselch/pi-server/plugins";
import { createWorktreesPlugin, type WorktreesServices } from "../../index.js";
import { worktreesContract, type WorktreeErrorCode } from "../../../contract.js";

export interface ConversationMessage { readonly role: "user" | "assistant"; readonly text: string }
export interface ConversationFixture { saved: boolean; title?: string; messages: readonly ConversationMessage[] }
export interface WorktreeTarget { branch: string; base?: string }

interface Conversation { title?: string; messages: readonly ConversationMessage[]; projectPath: string; sessionPath?: string }
interface Baseline { head: string; branch: string; status: string; notePath?: string; noteContent?: string }
type Outcome = WorktreeErrorCode | "plugin-unavailable";

function git(cwd: string, args: readonly string[]): string {
  return execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" }).trim();
}

/** Real Git plus narrow session ports; the plugin under test owns orchestration. */
export class WorktreeHostDriver {
  private root = "";
  private repo = "";
  private manager?: PluginManager;
  private services!: WorktreesServices;
  private conversation!: Conversation;
  private activeCount = 1;
  private working = false;
  private archived = false;
  private nextInitFailure = false;
  private readonly events: string[] = [];
  private baseCommits = new Map<string, string>();
  private baseline?: Baseline;
  private outcome?: Outcome;
  private freshSource?: { conversation: Conversation; expected: Conversation; events: number; history?: string };

  async givenRepository(): Promise<void> {
    this.root = mkdtempSync(join(tmpdir(), "pi-worktrees-"));
    this.repo = join(this.root, "repo");
    mkdirSync(this.repo);
    git(this.repo, ["init", "--initial-branch", "main"]);
    git(this.repo, ["config", "user.email", "worktrees@example.com"]);
    git(this.repo, ["config", "user.name", "Worktrees Test"]);
    writeFileSync(join(this.repo, "README.md"), "root\n");
    git(this.repo, ["add", "."]);
    git(this.repo, ["commit", "-m", "initial"]);
    this.services = this.createServices();
    this.manager = createPluginManager([createWorktreesPlugin(this.services)]);
    await this.manager.start();
    if (this.manager.list()[0]?.status !== "active") throw new Error("Worktrees plugin did not activate.");
  }

  private createServices(): WorktreesServices {
    return {
      getSession: async () => ({
        projectPath: this.conversation.projectPath,
        ...(this.conversation.sessionPath ? { sessionPath: this.conversation.sessionPath } : {}),
        saved: this.conversation.sessionPath !== undefined,
        status: this.working ? "running" as const : "idle" as const,
      }),
      createSession: async projectPath => {
        if (this.nextInitFailure) { this.nextInitFailure = false; throw new Error("Target session initialization failed."); }
        this.activeCount += 1;
        this.conversation = { messages: [], projectPath };
        this.events.push("create-session");
        return "created-session";
      },
      relocateSession: async (_sessionId, projectPath) => {
        if (this.nextInitFailure) { this.nextInitFailure = false; throw new Error("Target session initialization failed."); }
        this.conversation = { ...this.conversation, projectPath };
        this.events.push("relocate-session");
        return "moved-session";
      },
      archiveSession: async (sessionPath, archived) => {
        assert.equal(archived, true);
        this.events.push(`archive:${sessionPath}`);
        this.archived = true;
      },
    };
  }

  private client() {
    if (!this.manager) throw new Error("Repository is not prepared.");
    return this.manager.client(worktreesContract);
  }

  private async capture<T extends { ok: boolean; error?: { code: WorktreeErrorCode } }>(run: () => Promise<T>): Promise<T | { ok: false; error: { code: "plugin-unavailable"; message: string } }> {
    try {
      const result = await run();
      this.outcome = result.ok ? undefined : result.error?.code;
      return result;
    } catch (error) {
      this.outcome = "plugin-unavailable";
      return { ok: false, error: { code: "plugin-unavailable", message: error instanceof Error ? error.message : "Plugin unavailable." } };
    }
  }

  private currentBranch(): string { return git(this.conversation.projectPath, ["rev-parse", "--abbrev-ref", "HEAD"]); }

  async givenConversation(fixture: ConversationFixture): Promise<void> {
    const sessionPath = fixture.saved ? join(this.root, "sessions", "source.jsonl") : undefined;
    if (sessionPath) { mkdirSync(join(this.root, "sessions"), { recursive: true }); writeFileSync(sessionPath, ""); }
    this.conversation = { ...(fixture.title ? { title: fixture.title } : {}), messages: fixture.messages, projectPath: this.repo, ...(sessionPath ? { sessionPath } : {}) };
    this.captureBaseline();
  }

  private captureBaseline(): void {
    this.baseline = { head: git(this.repo, ["rev-parse", "HEAD"]), branch: git(this.repo, ["rev-parse", "--abbrev-ref", "HEAD"]), status: git(this.repo, ["status", "--porcelain"]) };
  }

  async prepareBaseBranch(branch: string): Promise<void> {
    git(this.repo, ["checkout", "-b", branch]);
    writeFileSync(join(this.repo, "release.txt"), "release\n");
    git(this.repo, ["add", "."]);
    git(this.repo, ["commit", "-m", "release base"]);
    this.baseCommits.set(branch, git(this.repo, ["rev-parse", "HEAD"]));
    git(this.repo, ["checkout", "main"]);
  }

  async prepareUncommittedFile(path: string, content: string): Promise<void> {
    writeFileSync(join(this.repo, path), content);
    this.captureBaseline();
    this.baseline = { ...this.baseline!, notePath: path, noteContent: content };
  }

  async givenWorkingSession(): Promise<void> { this.working = true; }
  async finishCurrentTurn(): Promise<void> { this.working = false; }
  async givenNextTargetInitializationFails(): Promise<void> { this.nextInitFailure = true; }

  async requestCreate(target: WorktreeTarget): Promise<void> {
    await this.capture(() => this.client().create({ sessionId: "source", branch: target.branch, base: target.base ?? this.currentBranch() }));
  }

  async requestMove(target: WorktreeTarget): Promise<void> {
    await this.capture(() => this.client().move({ sessionId: "source", branch: target.branch, base: target.base ?? this.currentBranch() }));
  }

  async retryMove(): Promise<void> {
    const result = await this.capture(() => this.client().retry({ sessionId: "source" }));
    if (!result.ok) throw new Error(`Retry failed: ${result.error.code}`);
  }

  async disablePlugin(): Promise<void> { await this.manager!.disable("worktrees"); }

  private resolveWorktreePath(branch: string): string {
    let path = "";
    for (const line of git(this.repo, ["worktree", "list", "--porcelain"]).split("\n")) {
      if (line.startsWith("worktree ")) path = line.slice("worktree ".length);
      else if (line.startsWith("branch refs/heads/") && line.endsWith(`/${branch}`)) return path;
    }
    return "";
  }

  async shouldHaveWorktree(branch: string, expected: { base: string; absentFiles?: readonly string[] }): Promise<void> {
    const path = this.resolveWorktreePath(branch);
    assert(path, `No linked worktree for ${branch}`);
    assert.equal(git(path, ["rev-parse", "--abbrev-ref", "HEAD"]), branch);
    const base = this.baseCommits.get(expected.base) ?? git(this.repo, ["rev-parse", expected.base]);
    assert.equal(git(path, ["rev-parse", "HEAD"]), base, `Worktree ${branch} is not based on ${expected.base}`);
    for (const file of expected.absentFiles ?? []) assert.equal(existsSync(join(path, file)), false, `${file} should not be transferred`);
  }

  async shouldHaveActiveConversation(expected: { title?: string; messages: readonly ConversationMessage[] }): Promise<void> {
    if (expected.title !== undefined) assert.equal(this.conversation.title, expected.title);
    assert.deepEqual(this.conversation.messages, expected.messages);
  }

  async shouldHaveActiveConversationCount(count: number): Promise<void> { assert.equal(this.activeCount, count); }

  async shouldArchiveOriginalHistoryAfterActivation(): Promise<void> {
    const relocate = this.events.indexOf("relocate-session");
    const archive = this.events.findIndex(event => event.startsWith("archive:"));
    assert(relocate !== -1 && archive > relocate, `Archive must follow activation: ${this.events.join(", ")}`);
    assert(this.archived);
  }

  async shouldNotArchiveOriginalHistory(): Promise<void> {
    assert.equal(this.events.some(event => event.startsWith("archive:")), false);
  }

  async shouldKeepPrimaryCheckout(): Promise<void> {
    const baseline = this.baseline!;
    assert.equal(git(this.repo, ["rev-parse", "HEAD"]), baseline.head);
    assert.equal(git(this.repo, ["rev-parse", "--abbrev-ref", "HEAD"]), baseline.branch);
    assert.equal(git(this.repo, ["status", "--porcelain"]), baseline.status);
    if (baseline.notePath) {
      assert.equal(existsSync(join(this.repo, baseline.notePath)), true);
      assert.equal(readFileSync(join(this.repo, baseline.notePath), "utf8"), baseline.noteContent);
    }
  }

  async shouldFail(reason: Outcome): Promise<void> { assert.equal(this.outcome, reason); }
  async shouldKeepCurrentTurnRunning(): Promise<void> { assert.equal(this.working, true); }
  async shouldKeepOriginalActiveAndUnarchived(): Promise<void> { assert.equal(this.archived, false); assert.equal(this.activeCount, 1); }
  async shouldHaveLinkedWorktreeCount(count: number): Promise<void> {
    const entries = git(this.repo, ["worktree", "list", "--porcelain"]).split("\n").filter(line => line.startsWith("worktree "));
    assert.equal(entries.length - 1, count);
  }
  async shouldKeepActiveRuntimeUsable(): Promise<void> {
    const session = await this.services.getSession("source");
    assert.equal(session.status, "idle");
  }

  async requestFreshSession(checkout: "current" | "primary"): Promise<void> {
    this.freshSource ??= {
      conversation: this.conversation,
      expected: structuredClone(this.conversation),
      events: this.events.filter(event => event.startsWith("archive:") || event === "relocate-session").length,
      ...(this.conversation.sessionPath ? { history: readFileSync(this.conversation.sessionPath, "utf8") } : {}),
    };
    await this.capture(() => this.client()["fresh-session"]({ sessionId: "source", checkout }));
  }

  async shouldUseCheckout(branch: string): Promise<void> {
    const expectedPath = branch === git(this.repo, ["rev-parse", "--abbrev-ref", "HEAD"]) ? this.repo : this.resolveWorktreePath(branch);
    assert(expectedPath, "Expected checkout must exist");
    assert.equal(realpathSync(this.conversation.projectPath), realpathSync(expectedPath));
    assert.equal(this.currentBranch(), branch);
  }

  async shouldRetainSourceConversation(): Promise<void> {
    assert(this.freshSource, "A fresh-session action must capture its source");
    assert.deepEqual(this.freshSource.conversation, this.freshSource.expected);
    assert.equal(this.events.filter(event => event.startsWith("archive:") || event === "relocate-session").length, this.freshSource.events);
    if (this.freshSource.conversation.sessionPath) assert.equal(readFileSync(this.freshSource.conversation.sessionPath, "utf8"), this.freshSource.history);
  }

  async renamePrimaryBranch(branch: string): Promise<void> {
    git(this.repo, ["branch", "-m", branch]);
    this.captureBaseline();
  }

  async dispose(): Promise<void> {
    await this.manager?.dispose().catch(() => undefined);
    if (this.root) await rm(this.root, { recursive: true, force: true });
  }
}
