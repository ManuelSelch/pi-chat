import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { createPluginManager } from "@manuelselch/pi-server/plugins";
import { createWorktreesPlugin, worktreesContract } from "../index.js";

test("lists real local and remote bases and creates a checkout without a source session", async () => {
  const root = mkdtempSync(join(tmpdir(), "worktree-launch-"));
  const repo = join(root, "repo");
  function git(cwd: string, ...args: string[]) { return execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" }).trim(); }
  const services = { getSession: vi.fn(), createSession: vi.fn(), getSessions: vi.fn(), archiveSession: vi.fn(), relocateSession: vi.fn(), withSessionScope: vi.fn() };
  const manager = createPluginManager([createWorktreesPlugin(services)]);
  try {
    await manager.start();
    const api = manager.client(worktreesContract);
    git(root, "init", "--initial-branch=trunk", repo);
    git(repo, "-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "--allow-empty", "-m", "one");
    const first = git(repo, "rev-parse", "HEAD");
    git(repo, "update-ref", "refs/remotes/origin/release", first);
    git(repo, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/release");
    git(repo, "-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "--allow-empty", "-m", "two");
    expect(await api["launch-context"]({ projectPath: repo })).toMatchObject({ ok: true, value: { defaultBase: "refs/heads/trunk", local: ["refs/heads/trunk"], remote: ["refs/remotes/origin/release"] } });
    expect(await api["add-checkout"]({ projectPath: repo, branch: "feat/new", base: "HEAD" })).toMatchObject({ ok: false, error: { code: "invalid-branch" } });
    const checkout = await api["add-checkout"]({ projectPath: repo, branch: "feat/new", base: "refs/remotes/origin/release" });
    if (!checkout.ok) throw new Error(checkout.error.message);
    expect(git(checkout.value.projectPath, "symbolic-ref", "--short", "HEAD")).toBe("feat/new");
    expect(git(checkout.value.projectPath, "rev-parse", "HEAD")).toBe(first);
    expect(services.getSession).not.toHaveBeenCalled();
    expect(services.createSession).not.toHaveBeenCalled();
    expect(git(repo, "symbolic-ref", "--short", "HEAD")).toBe("trunk");
  } finally { await manager.dispose(); rmSync(root, { force: true, recursive: true }); }
});
