import { afterEach, beforeEach, it } from "vitest";
import { LifecycleProcessDriver } from "../../../../testing/infra/pi-chat/lifecycle-process-driver.js";

let app: LifecycleProcessDriver;
beforeEach(async () => { app = new LifecycleProcessDriver(); await app.setup(); });
afterEach(async () => app.dispose());

it("starts and replaces a prebuilt server without invoking npm", async () => {
  app.usePrebuilt();
  await app.start();

  await app.run("replace");

  app.shouldSucceed();
  await app.shouldHaveReplacement();
  app.shouldNotBuild();
});

it("hands desktop plugin settings to the replacement without persisting or exporting secrets", async () => {
  app.usePrebuilt();
  await app.start();
  app.savePluginCredential();

  await app.run("replace");

  app.shouldSucceed();
  await app.shouldHavePrivatePluginCredential();
  app.shouldNotPersistPluginCredential();
});

it("remembers a desktop stop until the user starts the managed server again", async () => {
  app.usePrebuilt();
  await app.start();

  await app.run("stop");
  app.shouldSucceed();
  app.shouldRememberExplicitStop(true);

  await app.start();
  app.shouldRememberExplicitStop(false);
});

it("recovers a crashed server using durable launch intent", async () => {
  await app.start();
  await app.crashServer();

  await app.run("restart");

  app.shouldSucceed();
  await app.shouldHaveReplacement();
  app.shouldHaveInstalledThenBuilt();
});
it("restarts from the registered checkout rather than the caller's checkout", async () => {
  await app.start();
  app.useDifferentCallerCheckout();

  await app.run("restart");

  app.shouldSucceed();
  app.shouldHaveInstalledThenBuilt();
  await app.shouldHaveReplacement();
});
it("starts on restart even without a previous managed process", async () => {
  await app.run("restart");

  app.shouldSucceed();
  await app.shouldHaveReplacement();
});
it("retains launch intent after stop and starts it again on restart", async () => {
  await app.start();
  await app.run("stop");
  app.shouldRetainLaunchIntent();

  await app.run("restart");

  app.shouldSucceed();
  await app.shouldHaveReplacement();
});
it("leaves the current server running on installation failure", async () => {
  await app.start();
  app.failInstall();

  await app.run("restart");

  app.shouldFail("npm ci failed");
  app.shouldLog("registry unavailable");
  await app.shouldKeepOriginalServer();
});
it("leaves the current server running on build failure", async () => {
  await app.start();
  app.failBuild();

  await app.run("restart");

  app.shouldFail("npm run build failed");
  app.shouldLog("compile failed");
  await app.shouldKeepOriginalServer();
});
it("reports replacement startup failure with captured server diagnostics", async () => {
  await app.start();
  app.failStartup();

  await app.run("restart");

  app.shouldFail("Server exited");
  app.shouldLog("startup exploded", "server.log");
  app.shouldRetainLaunchIntent();
});
it("continues restart after its requesting process exits", async () => {
  await app.start();

  await app.restartFromShortLivedCaller();

  app.shouldSucceed();
  await app.shouldHaveReplacement();
});
it("replaces the server that is itself hosting the restart request", async () => {
  await app.start();

  await app.restartFromHostedSession();

  app.shouldSucceed();
  await app.shouldHaveReplacement();
});
it("treats stderr warnings as successful builds when the exit code is zero", async () => {
  await app.run("restart");

  app.shouldSucceed();
  app.shouldLog("nonfatal build warning");
});
it("does not report completion while the operation still owns the lock", () => {
  app.shouldHideTerminalStatusUntilUnlocked();
});
it("accepts a new operation as soon as completion is reported", async () => {
  await app.start();

  await app.run("stop");

  app.shouldSucceed();
});
it("serializes restart and stop instead of launching competing replacements", async () => {
  await app.start();
  await app.holdOperation();

  await app.shouldRejectConcurrentOperation();

  await app.shouldFinishPendingOperation();
  await app.shouldHaveReplacement();
});
it("refuses an occupied untracked port", async () => {
  await app.occupyPort();

  await app.run("restart");

  app.shouldFail("untracked listener");
});
it("never signals an unsafe PID record", async () => {
  await app.start();
  app.corruptPid();

  await app.run("restart");

  app.shouldFail("untracked listener");
});
it("never signals an unrelated live PID", async () => {
  await app.start();
  app.replacePidWithUnrelatedProcess();

  await app.run("restart");

  app.shouldFail("identity");
});
it("recovers a restart lock left by an exited process", async () => {
  await app.start();
  await app.crashServer();
  app.leaveStaleLock();

  await app.run("restart");

  app.shouldSucceed();
  await app.shouldHaveReplacement();
});
