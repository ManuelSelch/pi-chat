import { afterEach, beforeEach, test } from "vitest";
import { LocalPluginDriver } from "../infra/local-plugin-driver.js";

let app: LocalPluginDriver;
beforeEach(async () => { app = await LocalPluginDriver.create(); await app.start(); });
afterEach(async () => { await app.dispose(); });

test("discovers and updates a plugin from another directory without interrupting an active session", async () => {
  await app.startStreaming();
  await app.configureLocalPackage();
  await app.build(1);

  await app.rescan();
  await app.shouldSeeLocalPlugin(false);
  await app.enable();
  await app.shouldSeeLocalPlugin(true);
  await app.shouldUseBuild(1);

  await app.build(2);
  await app.rescan();
  await app.shouldUseBuild(1);

  await app.reload();
  await app.shouldUseBuild(2);
  await app.build(3);
  await app.reload();
  await app.shouldUseBuild(3);

  await app.breakBuild();
  await app.shouldRejectReloadKeepingOldBuild();
  await app.shouldUseBuild(3);
  await app.shouldKeepBundledGeneration();
  await app.shouldKeepStreaming();
  await app.shouldFinishOnSameConnection();
});

test("rejects a collision with a browser-only bundled ID", async () => {
  await app.configureLocalPackage("browser");
  await app.build(1);

  await app.shouldRejectScan("Duplicate plugin ID: browser.");
  await app.shouldKeepBundledGeneration();
});
