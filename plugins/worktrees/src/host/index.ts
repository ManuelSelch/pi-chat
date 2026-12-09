import { definePlugin, type HostPluginContext } from "@manuelselch/pi-sdk/plugins";
import { worktreesContract, type WorktreeContext, type WorktreeErrorCode, type WorktreeResult } from "../contract.js";
import { createWorktreesGit, GitFailure, type WorktreesGit } from "./git.js";

export interface WorktreesServices {
  getSession(sessionId: string): Promise<{ projectPath: string; sessionPath?: string; saved: boolean; status: "idle" | "running" | "blocked" }>;
  createSession(projectPath: string): Promise<string>;
  relocateSession(sessionId: string, projectPath: string): Promise<string>;
  archiveSession(sessionPath: string, archived: boolean): Promise<void>;
}

interface Recovery { projectPath: string; sourceSessionPath?: string }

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

/** Host entry: Git policy plus generic session transitions; no second session engine. */
export function createWorktreesHost(services: WorktreesServices, git: WorktreesGit = createWorktreesGit()) {
  const recovery = new Map<string, Recovery>();

  async function context(sessionId: string): Promise<WorktreeResult<WorktreeContext>> {
    try {
      const session = await services.getSession(sessionId);
      const branches = await git.context(session.projectPath);
      return { ok: true, value: { branches: branches.branches, currentBranch: branches.currentBranch, defaultBase: branches.currentBranch } };
    } catch (error) {
      return failure(classify(error, "workspace-unavailable"), message(error, "The current checkout is unavailable.")) as WorktreeResult<WorktreeContext>;
    }
  }

  async function activate(projectPath: string, sourceSessionPath: string | undefined, sessionId: string, relocate: boolean): Promise<WorktreeResult<{ sessionId: string; projectPath: string }>> {
    try {
      const next = relocate ? await services.relocateSession(sessionId, projectPath) : await services.createSession(projectPath);
      if (sourceSessionPath) await services.archiveSession(sourceSessionPath, true);
      recovery.delete(sessionId);
      return { ok: true, value: { sessionId: next, projectPath } };
    } catch (error) {
      const code = classify(error, "session-initialization");
      if (code !== "session-busy") recovery.set(sessionId, { projectPath, ...(sourceSessionPath ? { sourceSessionPath } : {}) });
      return failure(code, message(error, "Opening a session in the new checkout failed.")) as WorktreeResult<{ sessionId: string; projectPath: string }>;
    }
  }

  return {
    context,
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
      return activate(pending.projectPath, pending.sourceSessionPath, sessionId, true);
    },
  };
}

export function createWorktreesPlugin(services: WorktreesServices, git?: WorktreesGit) {
  return definePlugin({
    id: "worktrees",
    provides: [worktreesContract],
    host: async () => {
      const host = createWorktreesHost(services, git);
      return {
        setup(ctx: HostPluginContext) {
          ctx.provide(worktreesContract, {
            context: (input) => host.context(input.sessionId),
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
