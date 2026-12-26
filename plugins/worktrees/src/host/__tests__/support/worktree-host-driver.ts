import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rm } from "node:fs/promises";
import assert from "node:assert/strict";
import { createPluginManager, type PluginManager } from "@manuelselch/pi-server/plugins";
import { createWorktreesPlugin, type WorktreesServices, type WorktreeSessionRecord } from "../../index.js";
import { worktreesContract, type WorktreeErrorCode, type WorktreePushIdentity } from "../../../contract.js";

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
  private lifecyclePath = "";
  private featureBranch = "feat/lifecycle";
  private lifecycleSessions = new Map<string, WorktreeSessionRecord>();
  private closedSessions: string[] = [];
  private archivedPaths: string[] = [];
  private historyContents = new Map<string, string>();
  private sourceHead = "";
  private lifecycleBaseline = "";
  private lastFailureMessage = "";
  private freshSource?: { conversation: Conversation; expected: Conversation; events: number; history?: string };
  private pushExpected?: WorktreePushIdentity;
  private pushBaseline?: ReturnType<WorktreeHostDriver["pushState"]>;
  private readonly pushRemotes = new Map<string, string>();
  private pushSelection?: { remote: string; setUpstream: boolean };
  private requestedPushSelection?: { remote: string; setUpstream: boolean };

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
      getSession: async sessionId => this.lifecycleSessions.get(sessionId) ?? ({
        projectPath: this.conversation.projectPath,
        ...(this.conversation.sessionPath ? { sessionPath: this.conversation.sessionPath } : {}),
        saved: this.conversation.sessionPath !== undefined,
        status: this.working ? "running" as const : "idle" as const,
      }),
      getSessions: async paths => [...this.lifecycleSessions.values()].filter(session => paths.includes(session.projectPath)),
      withSessionScope: async (paths, operation) => {
        const sessions = [...this.lifecycleSessions.values()].filter(session => paths.includes(session.projectPath));
        if (sessions.some(session => session.status !== "idle")) throw Object.assign(new Error("Session is working."), { code: "sessionBusy" });
        return operation({
          sessions,
          archiveAndClose: async (ids, action) => {
            const selected = ids.map(id => { const session = this.lifecycleSessions.get(id); assert(session && sessions.includes(session)); return session; });
            const result = await action();
            for (const session of selected) {
              if (session.saved && session.sessionPath) {
                this.archivedPaths.push(session.sessionPath);
                this.events.push(`archive:${session.sessionPath}`);
              }
              this.closedSessions.push(session.sessionId);
              this.lifecycleSessions.delete(session.sessionId);
            }
            return result;
          },
        });
      },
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
      this.lastFailureMessage = result.ok ? "" : String((result as { error?: { message?: string } }).error?.message ?? "");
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
    this.baseline = { head: git(this.repo, ["rev-parse", "HEAD"]), branch: git(this.repo, ["rev-parse", "--abbrev-ref", "HEAD"]), status: this.meaningfulStatus(this.repo) };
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

  async retrySessionEntry(): Promise<void> {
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
    assert.equal(this.meaningfulStatus(this.repo), baseline.status);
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

  async givenLifecycleCheckout(options: { saved?: boolean; committedChange?: boolean; merged?: boolean; siblingSessions?: number; busySibling?: boolean; dirty?: "source" | "primary"; diverged?: boolean; conflict?: boolean; locked?: boolean }): Promise<void> {
    this.lifecyclePath = join(this.root, "feature");
    git(this.repo, ["worktree", "add", "-b", this.featureBranch, this.lifecyclePath]);
    this.lifecyclePath = realpathSync(this.lifecyclePath);
    if (options.committedChange || options.conflict) {
      writeFileSync(join(this.lifecyclePath, options.conflict ? "README.md" : "feature.txt"), "feature change\n");
      git(this.lifecyclePath, ["add", "."]);
      git(this.lifecyclePath, ["commit", "-m", "feature change"]);
    }
    this.sourceHead = git(this.lifecyclePath, ["rev-parse", "HEAD"]);
    if (options.conflict || options.diverged) {
      writeFileSync(join(this.repo, options.conflict ? "README.md" : "primary.txt"), "primary change\n");
      git(this.repo, ["add", "."]);
      git(this.repo, ["commit", "-m", "primary change"]);
    }
    if (options.merged) git(this.repo, ["merge", "--no-edit", this.featureBranch]);
    if (options.dirty) writeFileSync(join(options.dirty === "source" ? this.lifecyclePath : this.repo, "uncommitted.txt"), "keep unless discarded\n");
    if (options.locked) git(this.repo, ["worktree", "lock", this.lifecyclePath]);
    const messages = [{ role: "user", text: "Implement feature" }, { role: "assistant", text: "Feature ready" }] as const;
    await this.givenConversation({ saved: options.saved !== false, title: "Feature conversation", messages });
    this.conversation.projectPath = this.lifecyclePath;
    for (let index = 0; index <= (options.siblingSessions ?? 0); index++) {
      const sessionId = index === 0 ? "source" : `sibling-${index}`;
      const sessionPath = options.saved === false ? undefined : join(this.root, "sessions", `${sessionId}.jsonl`);
      if (sessionPath) {
        const content = JSON.stringify({ title: "Feature conversation", messages });
        writeFileSync(sessionPath, content);
        this.historyContents.set(sessionPath, content);
      }
      this.lifecycleSessions.set(sessionId, {
        sessionId, projectPath: this.lifecyclePath, ...(sessionPath ? { sessionPath } : {}),
        saved: !!sessionPath, status: index > 0 && options.busySibling ? "running" : "idle",
      });
    }
    this.captureLifecycleBaseline();
  }

  private lifecycleState(): string {
    return JSON.stringify({
      primaryHead: git(this.repo, ["rev-parse", "HEAD"]),
      primaryStatus: this.meaningfulStatus(this.repo),
      inventory: git(this.repo, ["worktree", "list", "--porcelain"]),
      sourceHead: this.lifecyclePath ? git(this.lifecyclePath, ["rev-parse", "HEAD"]) : "",
      sourceStatus: this.lifecyclePath ? this.meaningfulStatus(this.lifecyclePath) : "",
      sessions: [...this.lifecycleSessions], archives: this.archivedPaths, closed: this.closedSessions,
      history: [...this.historyContents.keys()].map(path => readFileSync(path, "utf8")),
    });
  }
  private captureLifecycleBaseline(): void { this.lifecycleBaseline = this.lifecycleState(); }

  private async inspection() {
    const result = await this.client().inspect({ sessionId: "source" });
    assert(result.ok, "Inspection must succeed before submitting an action");
    return result.value.expected;
  }

  async requestMerge(options: { remove: boolean }): Promise<void> {
    if (!this.lifecycleBaseline) this.captureLifecycleBaseline();
    const expected = await this.inspection();
    await this.capture(() => this.client().merge({ sessionId: "source", remove: options.remove, expected }));
  }
  async requestRemove(options: { discard: boolean }): Promise<void> {
    if (!this.lifecycleBaseline) this.captureLifecycleBaseline();
    const expected = await this.inspection();
    await this.capture(() => this.client().remove({ sessionId: "source", discard: options.discard, expected }));
  }
  /** Pi's own runtime metadata is untracked inside a checkout and is not a user change. */
  private meaningfulStatus(dir: string): string {
    return git(dir, ["status", "--porcelain"]).split("\n")
      .filter(line => line.trim() && !/^(\?\?) (\.pi-chat|\.pi-sessions|\.pi)\//.test(line) && !/^(\?\?) (auth|models-store)\.json$/.test(line))
      .join("\n");
  }

  async prepareInfrastructureFiles(): Promise<void> {
    for (const dir of [this.repo, this.lifecyclePath]) {
      mkdirSync(join(dir, ".pi-chat"), { recursive: true });
      writeFileSync(join(dir, ".pi-chat", "projects.json"), "{}\n");
      writeFileSync(join(dir, "auth.json"), "{}\n");
    }
    this.captureBaseline();
    this.captureLifecycleBaseline();
  }

  async shouldHaveMergedInto(branch: string): Promise<void> {
    assert.equal(git(this.repo, ["branch", "--show-current"]), branch);
    assert.equal(git(this.repo, ["merge-base", "--is-ancestor", this.sourceHead, "HEAD"]), "");
    assert.equal(readFileSync(join(this.repo, "feature.txt"), "utf8"), "feature change\n");
    assert.equal(this.meaningfulStatus(this.repo), "");
  }
  shouldHaveMergeCommitInto(target: string): void {
    assert.equal(git(this.repo, ["rev-parse", "HEAD^2"]), this.sourceHead);
    assert.equal(git(this.repo, ["log", "-1", "--format=%s"]), `Merge ${this.featureBranch} into ${target}`);
  }
  shouldHaveFastForwarded(): void {
    assert.equal(git(this.repo, ["rev-parse", "HEAD"]), this.sourceHead);
  }
  async shouldHaveClosedAndArchivedSessions(scope: "current" | "all"): Promise<void> {
    assert.equal(this.outcome, undefined, this.lastFailureMessage);
    const expectedIds = scope === "all" ? ["source", ...[...this.historyContents.keys()].filter(path => !path.endsWith("source.jsonl")).map(path => path.split("/").pop()!.replace(".jsonl", ""))] : ["source"];
    assert.deepEqual([...this.closedSessions].sort(), expectedIds.sort());
    const paths = [...this.historyContents.keys()].filter(path => expectedIds.some(id => path.endsWith(`/${id}.jsonl`)));
    assert.deepEqual([...this.archivedPaths].sort(), paths.sort());
    for (const id of expectedIds) assert.equal(this.lifecycleSessions.has(id), false);
  }
  async shouldKeepSiblingSessionsUsable(): Promise<void> {
    const siblings = [...this.lifecycleSessions.values()];
    assert(siblings.length > 0);
    for (const session of siblings) {
      assert(session.sessionId.startsWith("sibling-"));
      assert.equal(session.status, "idle");
      assert.equal(existsSync(session.projectPath), true);
      assert.equal(this.archivedPaths.includes(session.sessionPath!), false);
    }
  }
  async shouldRetainFeatureBranchAndHistory(): Promise<void> {
    assert.equal(git(this.repo, ["rev-parse", this.featureBranch]), this.sourceHead);
    for (const [path, content] of this.historyContents) assert.equal(readFileSync(path, "utf8"), content);
  }
  async shouldNotCreateReplacementSession(): Promise<void> { assert.equal(this.events.includes("create-session"), false); }
  async shouldHaveClosedUnwrittenSession(): Promise<void> {
    assert.equal(this.outcome, undefined);
    assert.deepEqual(this.closedSessions, ["source"]);
    assert.equal(this.lifecycleSessions.size, 0);
    assert.deepEqual(this.archivedPaths, []);
  }
  async shouldRejectLifecycleWithoutChanges(code: string): Promise<void> {
    assert.equal(this.outcome, code);
    assert.equal(this.lifecycleState(), this.lifecycleBaseline);
  }
  async shouldReportCleanupFailureAndKeepSessions(): Promise<void> {
    assert.equal(this.outcome, "cleanup-failed");
    assert.match(this.lastFailureMessage, /merged.*remov/i);
    assert(this.lifecycleSessions.has("source"));
    assert.deepEqual(this.closedSessions, []);
    assert.deepEqual(this.archivedPaths, []);
  }
  async unlockLifecycleCheckout(): Promise<void> { git(this.repo, ["worktree", "unlock", this.lifecyclePath]); }
  async finishSiblingTurn(): Promise<void> {
    for (const session of this.lifecycleSessions.values()) session.status = "idle";
  }
  async shouldHaveNoMergeInProgress(): Promise<void> {
    assert.equal(existsSync(join(this.repo, ".git", "MERGE_HEAD")), false);
    assert.equal(git(this.repo, ["ls-files", "-u"]), "");
  }

  async dispose(): Promise<void> {
    await this.manager?.dispose().catch(() => undefined);
    if (this.root) await rm(this.root, { recursive: true, force: true });
  }

  private pushPath(): string { return this.conversation.projectPath; }

  /** Snapshot every user file, including ignored files, without Git's mutable metadata. */
  private pushFiles(dir: string): unknown[] {
    return readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
      .filter(entry => entry.name !== ".git")
      .map(entry => {
        const path = join(dir, entry.name);
        return [entry.name, entry.isSymbolicLink() ? { link: readlinkSync(path) } : entry.isDirectory() ? this.pushFiles(path) : readFileSync(path).toString("base64")];
      });
  }

  private pushRemoteState(): Record<string, { refs: string; config: string }> {
    return Object.fromEntries([...this.pushRemotes].map(([name, path]) => [name, {
      refs: git(path, ["for-each-ref", "--format=%(refname) %(objectname)"]),
      config: readFileSync(join(path, "config"), "utf8"),
    }]));
  }

  private pushState() {
    const inventory = git(this.repo, ["worktree", "list", "--porcelain"]);
    const paths = inventory.split("\n").filter(line => line.startsWith("worktree ")).map(line => line.slice(9));
    return {
      local: JSON.stringify({
        inventory,
        heads: git(this.repo, ["for-each-ref", "refs/heads", "--format=%(refname) %(objectname)"]),
        checkouts: paths.map(path => ({ path, head: git(path, ["rev-parse", "HEAD"]), branch: git(path, ["branch", "--show-current"]), status: git(path, ["status", "--porcelain=v1", "--untracked-files=all"]), index: git(path, ["diff", "--cached", "--binary"]), files: this.pushFiles(path) })),
        conversation: this.conversation, sessions: [...this.lifecycleSessions],
        histories: this.pushFiles(join(this.root, "sessions")),
        events: this.events, activeCount: this.activeCount, working: this.working,
        archived: this.archived, archives: this.archivedPaths, closed: this.closedSessions,
      }),
      refs: git(this.repo, ["for-each-ref", "--format=%(refname) %(objectname)"]),
      config: readFileSync(join(this.repo, ".git", "config"), "utf8"),
      remotes: this.pushRemoteState(),
    };
  }

  async givenPushRemote(options: { name: string; upstreamBranch?: string; diverged?: boolean; unavailable?: boolean }): Promise<void> {
    const remote = join(this.root, `remote-${this.pushRemotes.size}.git`);
    mkdirSync(remote);
    git(remote, ["init", "--bare", "--initial-branch", "main"]);
    this.pushRemotes.set(options.name, remote);
    git(this.pushPath(), ["remote", "add", options.name, options.unavailable ? join(this.root, "unavailable.git") : remote]);
    const base = git(this.repo, ["rev-parse", "main"]);
    const branch = options.upstreamBranch ?? "fixture/base";
    git(this.pushPath(), ["push", remote, `${base}:refs/heads/${branch}`]);
    if (options.diverged) {
      const clone = join(this.root, `divergence-${this.pushRemotes.size}`);
      git(this.repo, ["clone", "--branch", branch, remote, clone]);
      git(clone, ["config", "user.email", "worktrees@example.com"]);
      git(clone, ["config", "user.name", "Worktrees Test"]);
      writeFileSync(join(clone, "remote-only.txt"), "remote divergence\n");
      git(clone, ["add", "."]);
      git(clone, ["commit", "-m", "remote-only change"]);
      git(clone, ["push", "origin", `HEAD:refs/heads/${branch}`]);
    }
    if (options.upstreamBranch) {
      git(this.pushPath(), ["fetch", options.name]);
      const current = git(this.pushPath(), ["branch", "--show-current"]);
      git(this.pushPath(), ["config", `branch.${current}.remote`, options.name]);
      git(this.pushPath(), ["config", `branch.${current}.merge`, `refs/heads/${options.upstreamBranch}`]);
    }
  }

  async givenPushFetchMapping(mapping: string): Promise<void> {
    git(this.pushPath(), ["config", "--add", "remote.origin.fetch", mapping]);
  }

  async givenPushTagCollision(): Promise<void> {
    git(this.pushPath(), ["tag", this.featureBranch]);
  }

  async givenImplicitPushConfiguration(): Promise<void> {
    git(this.pushPath(), ["tag", "-a", "unrelated-tag", "-m", "do not publish"]);
    git(this.pushPath(), ["config", "push.followTags", "true"]);
    git(this.pushPath(), ["config", "remote.origin.push", "refs/heads/main:refs/heads/unrelated"]);
    git(this.pushPath(), ["update-ref", "refs/remotes/origin/unrelated", "main"]);
    git(this.pushPath(), ["update-ref", "refs/remotes/other/untouched", "main"]);
  }

  async givenPrePushHook(mode: "reject" | "advance-head" | "block-config"): Promise<void> {
    const hook = join(this.repo, ".git", "hooks", "pre-push");
    // The local ref in the hook protocol must be the captured SHA, not HEAD.
    const action = mode === "reject" ? "exit 1" : mode === "advance-head"
      ? "git commit --allow-empty -m 'external HEAD advance' >/dev/null && git checkout -b external-switch >/dev/null"
      : 'mkdir "$(git rev-parse --git-common-dir)/config.lock"';
    writeFileSync(hook, `#!/bin/sh\nread local_ref local_sha remote_ref remote_sha\n[ "$local_ref" = "$(git rev-parse HEAD)" ] || exit 1\n${action}\n`, { mode: 0o755 });
  }

  async shouldPreserveCapturedBranchUpstreamAfterHeadRace(): Promise<void> {
    assert(this.pushExpected);
    assert.equal(git(this.pushPath(), ["branch", "--show-current"]), "external-switch");
    assert.notEqual(git(this.pushPath(), ["rev-parse", "HEAD"]), this.pushExpected.sourceHead);
    assert.equal(git(this.pushPath(), ["config", `branch.${this.pushExpected.sourceBranch}.remote`]), "origin");
    assert.equal(git(this.pushPath(), ["config", `branch.${this.pushExpected.sourceBranch}.merge`]), `refs/heads/${this.pushExpected.sourceBranch}`);
    assert.throws(() => git(this.pushPath(), ["config", "branch.external-switch.remote"]));
  }

  async givenRemotePushAcknowledgementTimeout(): Promise<void> {
    writeFileSync(join(this.pushRemotes.get("origin")!, "hooks", "post-receive"), "#!/bin/sh\nsleep 32\n", { mode: 0o755 });
  }

  async shouldReportUnconfirmedPublication(): Promise<void> {
    assert.equal(this.outcome, "push-failed");
    assert.match(this.lastFailureMessage!, /outcome is unconfirmed/);
    assert.match(this.lastFailureMessage!, /Check the remote branch before retrying/);
    assert(this.pushExpected && this.pushBaseline);
    assert.equal(git(this.pushRemotes.get("origin")!, ["rev-parse", `refs/heads/${this.pushExpected.sourceBranch}`]), this.pushExpected.sourceHead);
    assert.equal(this.pushState().local, this.pushBaseline.local);
    assert.equal(this.pushState().config, this.pushBaseline.config);
  }

  async shouldReportPublishedUpstreamFailure(): Promise<void> {
    assert.equal(this.outcome, "push-failed");
    assert.match(this.lastFailureMessage!, /was published, but setting its upstream failed/);
    assert(this.pushExpected);
    assert.equal(git(this.pushRemotes.get("origin")!, ["rev-parse", `refs/heads/${this.pushExpected.sourceBranch}`]), this.pushExpected.sourceHead);
  }

  async capturePushContext(): Promise<void> {
    const result = await this.client()["inspect-push"]({ sessionId: "source" });
    assert(result.ok, `Push inspection failed: ${JSON.stringify(result)}`);
    this.pushExpected = result.value.expected;
    assert.equal(this.pushExpected.sourceHead, git(this.pushPath(), ["rev-parse", "HEAD"]));
    this.pushBaseline = this.pushState();
  }

  async requestPush(options?: { remote: string; setUpstream: boolean }): Promise<void> {
    if (!this.pushExpected) await this.capturePushContext();
    const selection = options ?? this.pushSelection;
    this.requestedPushSelection = selection;
    await this.capture(() => this.client().push({ sessionId: "source", expected: this.pushExpected!, setUpstream: selection?.setUpstream ?? false, ...(selection ? { remote: selection.remote } : {}) }));
  }

  async shouldPublishCurrentHead(target: { remote: string; branch: string }): Promise<void> {
    assert.equal(this.outcome, undefined, this.lastFailureMessage);
    assert(this.pushExpected && this.pushBaseline);
    const remote = this.pushRemotes.get(target.remote);
    assert(remote, `Unknown fixture remote ${target.remote}`);
    assert.equal(git(remote, ["rev-parse", `refs/heads/${target.branch}`]), this.pushExpected.sourceHead);
    const withoutDestination = (refs: string) => refs.split("\n").filter(line => line && !line.startsWith(`refs/heads/${target.branch} `)).join("\n");
    assert.equal(withoutDestination(this.pushRemoteState()[target.remote]!.refs), withoutDestination(this.pushBaseline.remotes[target.remote]!.refs));
    assert.equal(this.pushRemoteState()[target.remote]!.config, this.pushBaseline.remotes[target.remote]!.config);
    await this.shouldKeepOtherPushRemotesUnchanged(target.remote);
  }

  async shouldHavePushUpstream(upstream: string): Promise<void> {
    assert.equal(git(this.pushPath(), ["rev-parse", "--abbrev-ref", "@{upstream}"]), upstream);
  }

  async shouldKeepOtherPushRemotesUnchanged(selectedRemote: string): Promise<void> {
    assert(this.pushBaseline);
    const current = this.pushRemoteState();
    for (const [name, state] of Object.entries(this.pushBaseline.remotes))
      if (name !== selectedRemote) assert.deepEqual(current[name], state, `Remote ${name} changed`);
  }

  async shouldKeepPushSourceUnchanged(): Promise<void> {
    assert(this.pushBaseline && this.pushExpected);
    assert.equal(this.pushState().local, this.pushBaseline.local);
    // Only the current branch's upstream configuration may be added by a successful push.
    const normalize = (config: string) => {
      let section = "";
      return config.split("\n").flatMap(line => {
        if (line.startsWith("[")) { section = line; return []; }
        if (!line.trim()) return [];
        if (section === `[branch "${this.pushExpected!.sourceBranch}"]` && /^\s*(remote|merge) =/.test(line)) return [];
        return [`${section}:${line}`];
      });
    };
    assert.deepEqual(normalize(this.pushState().config), normalize(this.pushBaseline.config));
    const destination = this.pushExpected.upstream?.remote ?? this.requestedPushSelection?.remote;
    const branch = this.pushExpected.upstream?.branch ?? this.pushExpected.sourceBranch;
    const allowedRef = `refs/remotes/${destination}/${branch}`;
    const unchangedRefs = (refs: string) => refs.split("\n").filter(line => !line.startsWith(`${allowedRef} `)).join("\n");
    const updatedRef = this.pushState().refs.split("\n").find(line => line.startsWith(`${allowedRef} `));
    if (updatedRef) assert.equal(updatedRef, `${allowedRef} ${this.pushExpected.sourceHead}`);
    assert.equal(unchangedRefs(this.pushState().refs), unchangedRefs(this.pushBaseline.refs));
    if (this.pushExpected.upstream) {
      const branch = this.pushExpected.sourceBranch!;
      assert.equal(git(this.pushPath(), ["config", `branch.${branch}.remote`]), this.pushExpected.upstream.remote);
      assert.equal(git(this.pushPath(), ["config", `branch.${branch}.merge`]), `refs/heads/${this.pushExpected.upstream.branch}`);
    } else if (this.requestedPushSelection?.setUpstream) {
      const branch = this.pushExpected.sourceBranch!;
      assert.equal(git(this.pushPath(), ["config", `branch.${branch}.remote`]), this.requestedPushSelection.remote);
      assert.equal(git(this.pushPath(), ["config", `branch.${branch}.merge`]), `refs/heads/${branch}`);
    } else {
      assert.equal(this.pushState().config, this.pushBaseline.config);
    }
  }

  async givenPushBlocked(reason: "no-remote" | "detached-head" | "upstream-required" | "invalid-remote" | "context-changed"): Promise<void> {
    if (reason !== "no-remote") await this.givenPushRemote({ name: "origin", ...(reason === "context-changed" ? { upstreamBranch: this.featureBranch } : {}) });
    if (reason === "detached-head") git(this.pushPath(), ["checkout", "--detach"]);
    if (reason === "invalid-remote") this.pushSelection = { remote: "not-configured", setUpstream: true };
    await this.capturePushContext();
    if (reason === "context-changed") {
      git(this.pushPath(), ["commit", "--allow-empty", "-m", "context changed after inspection"]);
      this.pushBaseline = this.pushState();
    }
  }

  async shouldRejectPushWithoutChanges(reason: string): Promise<void> {
    assert.equal(this.outcome, reason, this.lastFailureMessage);
    assert(this.pushBaseline);
    assert.deepEqual(this.pushState(), this.pushBaseline);
  }

  async reconcilePushDivergence(): Promise<void> {
    assert(this.pushExpected?.upstream);
    const { remote, branch } = this.pushExpected.upstream;
    git(this.pushPath(), ["fetch", remote]);
    git(this.pushPath(), ["merge", "--no-edit", `refs/remotes/${remote}/${branch}`]);
  }
}
