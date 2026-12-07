import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { verifyPluginPackage } from "../../../scripts/verify-plugin-package.mjs";
await verifyPluginPackage();
const { tokenUsagePlugin, tokenUsageContract } = await import("@manuelselch/pi-plugin-token-usage");
assert.equal(tokenUsagePlugin.id, tokenUsageContract.id);
assert.equal(typeof tokenUsagePlugin.host().setup, "function");
assert.equal("web" in tokenUsagePlugin, false);
execFileSync(process.execPath, ["--conditions=browser", "--input-type=module", "-e", `
import assert from "node:assert/strict";
import { tokenUsagePlugin, tokenUsageUI } from "@manuelselch/pi-plugin-token-usage";
assert.equal("host" in tokenUsagePlugin, false);
assert.equal(tokenUsagePlugin.web(), tokenUsageUI);
assert.equal(tokenUsageUI.contributions[0].placement, "side-panel");
`], { stdio: "pipe" });
console.log("Verified isolated host/web entries and compiled token-usage artifacts.");
