import { describe, expect, it } from "vitest";
import { createRepositoryResolver, projectKeysByCwd } from "../repository-resolver.js";
import type { StatsIndex } from "../../vendor/pi-stats/types.js";

function index(cwds: string[]): StatsIndex {
  return {
    sessions: cwds.map((cwd) => ({
      path: `${cwd}.jsonl`, sessionId: cwd, cwd, createdAt: 0, lastActivityAt: 0, source: "main", usage: [], toolCalls: [], activityMessages: [], activityInvocations: [],
    })),
    usage: [],
    toolCalls: [],
    diagnostics: { discoveredFiles: cwds.length, parsedFiles: cwds.length, reusedFiles: 0, ignoredFiles: 0, unreadableFiles: 0, malformedLines: 0 },
  };
}

describe("createRepositoryResolver", () => {
  it("maps a linked worktree to its repository root", async () => {
    const resolver = createRepositoryResolver(async () => "/repo/main/.git\n");

    await expect(resolver.repositoryRoot("/repo/worktrees/feature")).resolves.toBe("/repo/main");
  });

  it("caches each working directory", async () => {
    const calls: string[][] = [];
    const resolver = createRepositoryResolver(async (command, args) => { calls.push([command, ...args]); return "/repo/main/.git\n"; });

    await resolver.repositoryRoot("/repo/worktrees/a");
    await resolver.repositoryRoot("/repo/worktrees/a");

    expect(calls).toHaveLength(1);
  });

  it("returns null outside a repository", async () => {
    const resolver = createRepositoryResolver(async () => { throw new Error("not a repository"); });

    await expect(resolver.repositoryRoot("/tmp/not-a-repo")).resolves.toBeNull();
  });
});

describe("projectKeysByCwd", () => {
  it("merges a linked worktree into its repository", async () => {
    const lookup = { repositoryRoot: async (cwd: string) => cwd.startsWith("/srv/repo") ? "/srv/repo" : null };

    const keys = await projectKeysByCwd(index(["/srv/repo", "/srv/repo/.worktrees/feature"]), lookup);

    expect(keys.get("/srv/repo/.worktrees/feature")).toBe("/srv/repo");
  });

  it("merges a deleted worktree into a live repository of the same name", async () => {
    const lookup = { repositoryRoot: async (cwd: string) => cwd === "/srv/repo" ? "/srv/repo" : null };

    const keys = await projectKeysByCwd(index(["/srv/repo", "/Users/u/.worktrees/repo/feat-old"]), lookup);

    expect(keys.get("/Users/u/.worktrees/repo/feat-old")).toBe("/srv/repo");
  });

  it("groups an unknown deleted worktree under its worktree parent", async () => {
    const keys = await projectKeysByCwd(index(["/Users/u/.worktrees/other/feat-x"]), { repositoryRoot: async () => null });

    expect(keys.get("/Users/u/.worktrees/other/feat-x")).toBe("/Users/u/.worktrees/other");
  });

  it("keeps a path outside a worktree and repository", async () => {
    const keys = await projectKeysByCwd(index(["/tmp/scratch"]), { repositoryRoot: async () => null });

    expect(keys.get("/tmp/scratch")).toBe("/tmp/scratch");
  });
});
