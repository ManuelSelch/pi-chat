import { realpath } from "node:fs/promises";
import { basename } from "node:path";
import { definePlugin, type HostPluginContext } from "@manuelselch/pi-sdk/plugins";
import { worktreesContract, type WorktreeContext, type WorktreeErrorCode, type WorktreeIdentity, type WorktreeInspection, type WorktreeResult } from "../contract.js";
import { createWorktreesGit, GitFailure, readLaunchContext, type WorktreesGit } from "./git.js";
import { samePushIdentity } from "./git-push.js";
import type { WorktreePushIdentity, WorktreePushInspection, WorktreePushValue } from "../contract.js";

export interface WorktreeSessionRecord {
  sessionId: string;
  projectPath: string;
  sessionPath?: string;
  saved: boolean;
  status: "idle" | "running" | "blocked";
}

export interface WorktreeSessionScope {
  sessions: WorktreeSessionRecord[];
  archiveAndClose<T>(sessionIds: readonly string[], action: () => Promise<T>): Promise<T>;
}

export interface WorktreesServices {
  getSession(sessionId: string): Promise<{ projectPath: string; sessionPath?: string; saved: boolean; status: "idle" | "running" | "blocked" }>;
  createSession(projectPath: string): Promise<string>;
  relocateSession(sessionId: string, projectPath: string): Promise<string>;
  archiveSession(sessionPath: string, archived: boolean): Promise<void>;
  getSessions(projectPaths: readonly string[]): Promise<WorktreeSessionRecord[]>;
  withSessionScope<T>(projectPaths: readonly string[], operation: (scope: WorktreeSessionScope) => Promise<T>): Promise<T>;
}

interface Recovery { projectPath: string; sourceSessionPath?: string; relocate: boolean }

function failure(code: WorktreeErrorCode, message: string): WorktreeResult<never> {
  return { ok: false, error: { code, message } };
}

function classify(error: unknown, fallback: WorktreeErrorCode): WorktreeErrorCode {
  if (error instanceof GitFailure) return error.kind === "branch-in-use" ? "branch-in-use" : error.kind;
  if ((error as { code?: string })?.code === "sessionBusy") return "session-busy";
  return fallback;
}

function message(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim() ? error.message : fallback;
}

function sameIdentity(actual: WorktreeIdentity, expected: WorktreeIdentity): boolean {
  return actual.sourcePath === expected.sourcePath && actual.sourceHead === expected.sourceHead
    && actual.targetPath === expected.targetPath && actual.targetBranch === expected.targetBranch && actual.targetHead === expected.targetHead;
}

type LifecycleValue = { merged: boolean; removed: boolean };

/** Host entry: Git policy plus generic session transitions; no second session engine. */
export function createWorktreesHost(services: WorktreesServices, git: WorktreesGit = createWorktreesGit()) {
  const recovery = new Map<string, Recovery>();

  async function context(sessionId: string): Promise<WorktreeResult<WorktreeContext>> {
    try {
      const session = await services.getSession(sessionId);
      const [branches, primaryPath] = await Promise.all([git.context(session.projectPath), git.primaryCheckout(session.projectPath)]);
      const resolved = await realpath(session.projectPath).catch(() => session.projectPath);
      return { ok: true, value: { repositoryName: basename(primaryPath), branches: branches.branches, currentBranch: branches.currentBranch, defaultBase: branches.currentBranch, primary: resolved === primaryPath } };
    } catch (error) {
      return failure(classify(error, "workspace-unavailable"), message(error, "The current checkout is unavailable.")) as WorktreeResult<WorktreeContext>;
    }
  }

  async function inspect(sessionId: string): Promise<WorktreeResult<WorktreeInspection>> {
    try {
      const session = await services.getSession(sessionId);
      const details = await git.inspect(session.projectPath);
      const scoped = await services.getSessions([details.expected.sourcePath, details.expected.targetPath]);
      const sessions = scoped.filter(entry => entry.projectPath === details.expected.sourcePath).length;
      return { ok: true, value: { ...details, sessions, busy: scoped.some(entry => entry.status !== "idle") } };
    } catch (error) {
      return failure(classify(error, "workspace-unavailable"), message(error, "The current checkout is unavailable.")) as WorktreeResult<WorktreeInspection>;
    }
  }

  /** Shared preflight: an idle captured session in a clean, unchanged linked worktree. */
  async function preflight(sessionId: string, expected: WorktreeIdentity, action: "merge" | "remove"): Promise<{ details: WorktreeInspection } | WorktreeResult<never>> {
    const session = await services.getSession(sessionId).catch(() => undefined);
    if (!session) return failure("session-initialization", "The session is unavailable.");
    if (session.status !== "idle") return failure("session-busy", `Wait for this session to finish before ${action === "merge" ? "merging" : "removing"}.`);
    let details: WorktreeInspection;
    try { details = { ...(await git.inspect(session.projectPath)), sessions: 0, busy: false }; }
    catch (error) { return failure(classify(error, "workspace-unavailable"), message(error, "The current checkout is unavailable.")); }
    if (details.primary) return failure("primary-checkout", action === "merge" ? "The primary checkout has no worktree to merge." : "The primary checkout cannot be removed.");
    if (!sameIdentity(details.expected, expected)) return failure("context-changed", "The checkout changed since you confirmed. Review it again before continuing.");
    return { details };
  }

  async function activate(projectPath: string, sourceSessionPath: string | undefined, sessionId: string, relocate: boolean): Promise<WorktreeResult<{ sessionId: string; projectPath: string }>> {
    try {
      const next = relocate ? await services.relocateSession(sessionId, projectPath) : await services.createSession(projectPath);
      if (sourceSessionPath) await services.archiveSession(sourceSessionPath, true);
      recovery.delete(sessionId);
      return { ok: true, value: { sessionId: next, projectPath } };
    } catch (error) {
      const code = classify(error, "session-initialization");
      if (code !== "session-busy") recovery.set(sessionId, { projectPath, relocate, ...(sourceSessionPath ? { sourceSessionPath } : {}) });
      return failure(code, message(error, "Opening a session in the new checkout failed.")) as WorktreeResult<{ sessionId: string; projectPath: string }>;
    }
  }

  return {
    context,
    inspect,
    async inspectPush(sessionId: string): Promise<WorktreeResult<WorktreePushInspection>> {
      try {
        const session = await services.getSession(sessionId);
        const details = await git.inspectPush(session.projectPath);
        const sessions = await services.getSessions([details.sourcePath]);
        return { ok: true, value: { ...details, busy: session.status !== "idle" || sessions.some(entry => entry.status !== "idle") } };
      } catch (error) {
        return failure(classify(error, "workspace-unavailable"), error instanceof GitFailure ? error.message : "The current checkout is unavailable.");
      }
    },
    async push(sessionId: string, expected: WorktreePushIdentity, remote: string | undefined, setUpstream: boolean): Promise<WorktreeResult<WorktreePushValue>> {
      try {
        const check = async () => {
          const session = await services.getSession(sessionId);
          if (session.status !== "idle") throw new GitFailure("Wait for this session to finish before pushing.", "session-busy");
          const details = await git.inspectPush(session.projectPath);
          if (!samePushIdentity(details.expected, expected)) throw new GitFailure("The checkout changed. Review it again before pushing.", "context-changed");
          return details;
        };
        const details = await check();
        return await services.withSessionScope([details.sourcePath], async scope => {
          if (scope.sessions.some(entry => entry.status !== "idle")) throw new GitFailure("Wait for sessions in this checkout to finish before pushing.", "session-busy");
          await check();
          const value = await git.push(expected, remote, setUpstream);
          return { ok: true as const, value };
        });
      } catch (error) {
        return failure(classify(error, "push-failed"), error instanceof GitFailure ? error.message : "Pushing failed. Check remote access and connectivity before retrying.");
      }
    },
    async merge(sessionId: string, remove: boolean, expected: WorktreeIdentity): Promise<WorktreeResult<LifecycleValue>> {
      const ready = await preflight(sessionId, expected, "merge");
      if ("ok" in ready) return ready as WorktreeResult<never>;
      const { details } = ready;
      if (details.dirtySource || details.dirtyTarget) return failure("dirty-checkout", "Commit or discard changes in both checkouts before merging.") as WorktreeResult<never>;
      try {
        return await services.withSessionScope([details.expected.sourcePath, details.expected.targetPath], async scope => {
          const ids = remove ? scope.sessions.filter(entry => entry.projectPath === details.expected.sourcePath).map(entry => entry.sessionId) : [sessionId];
          await scope.archiveAndClose(ids, async () => {
            await git.merge(details.expected, details.sourceBranch);
            if (!remove) return;
            try { await git.remove(details.expected, false); }
            catch { throw new GitFailure("The branch was merged, but removing the worktree failed. The worktree and sessions are kept.", "cleanup-failed"); }
          });
          return { ok: true as const, value: { merged: true, removed: remove } };
        });
      } catch (error) {
        return failure(classify(error, "git-failed"), message(error, "Merging the worktree failed.")) as WorktreeResult<never>;
      }
    },
    async remove(sessionId: string, discard: boolean, expected: WorktreeIdentity): Promise<WorktreeResult<LifecycleValue>> {
      const ready = await preflight(sessionId, expected, "remove");
      if ("ok" in ready) return ready as WorktreeResult<never>;
      const { details } = ready;
      if (details.dirtySource && !discard) return failure("discard-required", "This worktree has uncommitted changes. Confirm discarding them to remove it.") as WorktreeResult<never>;
      try {
        return await services.withSessionScope([details.expected.sourcePath, details.expected.targetPath], async scope => {
          const ids = scope.sessions.filter(entry => entry.projectPath === details.expected.sourcePath).map(entry => entry.sessionId);
          await scope.archiveAndClose(ids, async () => { await git.remove(details.expected, discard); });
          return { ok: true as const, value: { merged: details.merged, removed: true } };
        });
      } catch (error) {
        return failure(classify(error, "git-failed"), message(error, "Removing the worktree failed.")) as WorktreeResult<never>;
      }
    },
    async freshSession(sessionId: string, checkout: "current" | "primary") {
      let projectPath: string;
      try {
        const session = await services.getSession(sessionId);
        projectPath = checkout === "primary" ? await git.primaryCheckout(session.projectPath) : session.projectPath;
      } catch (error) {
        return failure(classify(error, "workspace-unavailable"), message(error, "The requested checkout is unavailable."));
      }
      try {
        const next = await services.createSession(projectPath);
        return { ok: true as const, value: { sessionId: next, projectPath } };
      } catch (error) {
        return failure(classify(error, "session-initialization"), message(error, "Opening a new session failed. Try again."));
      }
    },
    async create(sessionId: string, branch: string, base: string) {
      try {
        const session = await services.getSession(sessionId);
        const worktree = await git.add(session.projectPath, branch, base);
        return activate(worktree.path, undefined, sessionId, false);
      } catch (error) {
        return failure(classify(error, "git-failed"), message(error, "Creating the worktree failed.")) as WorktreeResult<{ sessionId: string; projectPath: string }>;
      }
    },
    async move(sessionId: string, branch: string, base: string) {
      const session = await services.getSession(sessionId).catch(() => undefined);
      if (!session) return failure("session-initialization", "The session is unavailable.") as WorktreeResult<{ sessionId: string; projectPath: string }>;
      if (session.status !== "idle") return failure("session-busy", "Wait for this session to finish before moving.") as WorktreeResult<{ sessionId: string; projectPath: string }>;
      let worktree: { path: string };
      try {
        worktree = await git.add(session.projectPath, branch, base);
      } catch (error) {
        return failure(classify(error, "git-failed"), message(error, "Creating the worktree failed.")) as WorktreeResult<{ sessionId: string; projectPath: string }>;
      }
      // An unwritten session has no saved file to archive.
      return activate(worktree.path, session.saved ? session.sessionPath : undefined, sessionId, true);
    },
    async retry(sessionId: string) {
      const pending = recovery.get(sessionId);
      if (!pending) return failure("session-initialization", "There is nothing to retry.") as WorktreeResult<{ sessionId: string; projectPath: string }>;
      return activate(pending.projectPath, pending.sourceSessionPath, sessionId, pending.relocate);
    },
  };
}

export function createWorktreesPlugin(services: WorktreesServices, git: WorktreesGit = createWorktreesGit()) {
  return definePlugin({
    id: "worktrees",
    provides: [worktreesContract],
    host: async () => {
      const host = createWorktreesHost(services, git);
      return {
        setup(ctx: HostPluginContext) {
          ctx.provide(worktreesContract, {
            context: (input) => host.context(input.sessionId),
            "launch-context": async ({ projectPath }) => {
              try { return { ok: true as const, value: await readLaunchContext(projectPath) }; }
              catch { return failure("workspace-unavailable", "The selected Git repository is unavailable."); }
            },
            "add-checkout": async ({ projectPath, branch, base }) => {
              try {
                const refs = await readLaunchContext(projectPath);
                if (!refs.local.includes(base) && !refs.remote.includes(base)) return failure("invalid-branch", "The selected base is no longer available.");
                if (branch.startsWith("-") || branch.startsWith("@{")) return failure("invalid-branch", "Enter a valid branch name.");
                if (refs.local.includes(`refs/heads/${branch}`)) return failure("branch-in-use", "This branch already exists.");
                const checkout = await git.add(refs.repositoryPath, branch, base);
                return { ok: true as const, value: { projectPath: checkout.path } };
              } catch (error) {
                const code = classify(error, "git-failed");
                return failure(code, code === "invalid-branch" ? "Enter a valid branch name." : code === "branch-in-use" ? "This branch or checkout already exists." : "Git could not create the worktree. Check the repository and destination.");
              }
            },
            inspect: (input) => host.inspect(input.sessionId),
            "inspect-push": (input) => host.inspectPush(input.sessionId),
            push: (input) => host.push(input.sessionId, input.expected, input.remote, input.setUpstream),
            merge: (input) => host.merge(input.sessionId, input.remove, input.expected),
            remove: (input) => host.remove(input.sessionId, input.discard, input.expected),
            "fresh-session": (input) => host.freshSession(input.sessionId, input.checkout),
            create: (input) => host.create(input.sessionId, input.branch, input.base),
            move: (input) => host.move(input.sessionId, input.branch, input.base),
            retry: (input) => host.retry(input.sessionId),
          });
        },
      };
    },
  });
}

export * from "../contract.js";
