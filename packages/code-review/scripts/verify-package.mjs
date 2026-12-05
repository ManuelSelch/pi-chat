import { verifyPluginPackage } from "../../../scripts/verify-plugin-package.mjs";
await verifyPluginPackage();
const {sendReview}=await import("@manuelselch/pi-code-review/delivery");
if(typeof sendReview!=="function") throw new Error("Missing delivery helper");
const {FileTreeRow,FileIdentity,FileBrowserLayout}=await import("@manuelselch/pi-code-review/navigation");
const {fileKind}=await import("@manuelselch/pi-code-review/file-kind");
if([FileTreeRow,FileIdentity,FileBrowserLayout,fileKind].some(value=>typeof value!=="function")) throw new Error("Missing shared navigation exports");
console.log("Verified shared code-review library artifacts.");
