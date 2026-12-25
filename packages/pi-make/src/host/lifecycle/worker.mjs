import { readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { runOperation } from "./service.mjs";

// Jobs come only from the spawning parent, never from command-line JSON.
if (!process.connected) process.exit(1);
const received = new Promise(resolve => {
  const disconnected = () => process.exit(1);
  process.once("disconnect", disconnected);
  process.once("message", job => {
    process.removeListener("disconnect", disconnected);
    resolve(job);
  });
});
process.send("ready");
const job = await received;
process.send("accepted");
// Parent hands the lock to us before any mutation. If it dies before handoff,
// leave recovery to the next requester rather than racing a second helper.
for (let attempt = 0; attempt < 100; attempt++) {
  let owner;
  try { owner = JSON.parse(readFileSync(join(job.directory, "lifecycle-lock/owner.json"), "utf8")); }
  catch { break; }
  if (owner.pid === process.pid) {
    await runOperation(job);
    process.exit(0);
  }
  await delay(50);
}
process.exit(1);
