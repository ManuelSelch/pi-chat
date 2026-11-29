import { verifyPluginPackage } from "../../../scripts/verify-plugin-package.mjs";
await verifyPluginPackage();
const {sendReview}=await import("@manuelselch/pi-code-review/delivery");
if(typeof sendReview!=="function") throw new Error("Missing delivery helper");
console.log("Verified shared code-review library artifacts.");
