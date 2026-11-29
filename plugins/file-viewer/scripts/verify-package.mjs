import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { verifyPluginPackage } from "../../../scripts/verify-plugin-package.mjs";
await verifyPluginPackage();
const {createFileViewerPlugin,fileViewerContract}=await import("@manuelselch/pi-plugin-file-viewer");
const plugin=createFileViewerPlugin({getSession:async()=>({projectPath:"/project"})});
assert.equal(plugin.id,fileViewerContract.id);
assert.equal(typeof plugin.host().setup,"function");
assert.equal("web" in plugin,false);
execFileSync(process.execPath,["--conditions=browser","--input-type=module","-e",`
import assert from "node:assert/strict";
import {fileViewerPlugin,fileViewerUI} from "@manuelselch/pi-plugin-file-viewer";
assert.equal("host" in fileViewerPlugin,false);
assert.equal(fileViewerPlugin.web(),fileViewerUI);
assert.equal(fileViewerUI.contributions[0].placement,"side-panel");
`],{stdio:"pipe"});
console.log("Verified isolated file-viewer host/web entries.");
