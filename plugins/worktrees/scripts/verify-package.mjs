import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { verifyPluginPackage } from "../../../scripts/verify-plugin-package.mjs";
await verifyPluginPackage();
const host = await import("@manuelselch/pi-plugin-worktrees");
assert.equal(host.worktreesContract.id, "worktrees");
assert.equal(typeof host.createWorktreesPlugin, "function");
const services = {
  getSession: async () => ({ projectPath: "/project", status: "idle" }),
  createSession: async () => "created",
  relocateSession: async () => "moved",
  archiveSession: async () => {},
};
assert.equal(host.createWorktreesPlugin(services).id, "worktrees");
assert.equal("createWorktreesPlugin" in (await import("@manuelselch/pi-plugin-worktrees/web")), false);
const { createPlugin } = await import("@manuelselch/pi-plugin-worktrees/catalog/host");
assert.equal(createPlugin(services).plugin.id, "worktrees");
assert.equal(createPlugin(services).rpcContracts.length, 1);
assert.equal(typeof createPlugin(services).sessionTools, "function");
execFileSync(process.execPath, ["--conditions=browser", "--input-type=module", "-e", `
import assert from "node:assert/strict";
import { worktreesPlugin, worktreesUI } from "@manuelselch/pi-plugin-worktrees";
assert.equal("host" in worktreesPlugin, false);
assert.equal(worktreesPlugin.web(), worktreesUI);
assert.deepEqual(worktreesUI.contributions.map(entry => entry.placement), ["session.header-context"]);
assert.deepEqual(worktreesUI.commands.map(entry => entry.id), ["worktrees.create", "worktrees.move", "worktrees.push", "worktrees.merge", "worktrees.remove", "worktrees.here", "worktrees.main"]);
assert.equal(typeof worktreesUI.Workspace, "function");
assert.equal(typeof worktreesUI.useWorkspace, "function");
assert.equal(typeof worktreesUI.useRefreshCommands, "function");
const { plugin } = await import("@manuelselch/pi-plugin-worktrees/catalog/web");
assert.equal(plugin, worktreesPlugin);
`], { stdio: "pipe" });
console.log("Verified isolated host/web entries and compiled worktrees artifacts.");
