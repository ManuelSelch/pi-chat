import { afterEach, beforeEach, it } from "vitest";
import { LifecycleCommandDriver } from "../../testing/infra/pi-chat/lifecycle-command-driver.js";

let app: LifecycleCommandDriver;
beforeEach(() => { app = new LifecycleCommandDriver(); });
afterEach(() => app.dispose());

it("registers only pi-chat and completes lifecycle subcommands", async () => {
  await app.shouldOfferLifecycleCommands();
});
it.each(["", " \t\r\n\u00a0\u2003 "])("shows status without changing lifecycle for %j", async input => {
  app.withRunningServer();

  await app.run(input);

  app.shouldNotify("running on", "info");
  app.shouldNotHaveRequestedReplacement();
});
it.each(["invalid", "stop extra", "restart extra", "stop\nextra", `restart${" ".repeat(100_000)}extra`])("rejects invalid command %.30s", async input => {
  await app.run(input);

  app.shouldNotify("Usage:", "warning");
  app.shouldNotHaveSignaledProcesses();
  app.shouldNotHaveExecutedCommands();
});
it("start reuses the managed server without rebuilding or opening a browser with --no-open", async () => {
  app.withRunningServer();

  await app.run("start --no-open");

  app.shouldNotify("already runs", "info");
  app.shouldNotHaveRequestedReplacement();
  app.shouldNotHaveSpawnedProcesses();
});
it.each(["start --port 9988 --cwd /chosen --no-open", " \tstart\t\r\n\u00a0\u2003--port 9988 --cwd /chosen --no-open \n", `start${" ".repeat(100_000)}--port 9988 --cwd /chosen --no-open`])("preserves launch options %.30s", async input => {
  app.withFreePort();

  await app.run(input);

  app.shouldHaveStartedOn(9988, "/chosen");
});
it("does not adopt a manually started Pi Chat", async () => {
  app.withUnmanagedServer();

  await app.run("start --no-open");

  app.shouldNotify("outside these commands", "info");
  app.shouldNotHaveRequestedReplacement();
});
it("stop delegates to the independent helper", async () => {
  app.withRunningServer();

  await app.run("stop");

  app.shouldHaveRequested("stop");
});
it("does not launch a helper for stop without a registration", async () => {
  await app.run("stop");

  app.shouldNotify("No managed", "warning");
  app.shouldNotHaveRequestedReplacement();
});
it("reports a concurrent lifecycle lock without direct execution", async () => {
  app.withRestartLockHeld();

  await app.run("restart");

  app.shouldFinishWith("lifecycle lock", "error");
  app.shouldNotHaveExecutedCommands();
});
it("restart recovers a crashed managed server instead of refusing it", async () => {
  app.withCrashedServer();

  await app.run("restart");

  app.shouldNotify("Restarting Pi Chat", "info");
  app.shouldHaveRequested("restart");
  app.shouldFinishWith("restarted", "info");
});
it("restart uses the registered checkout and Node rather than this extension's checkout", async () => {
  app.withRunningServer();

  await app.run("restart");

  app.shouldHaveRequested("restart");
  app.shouldNotHaveExecutedCommands();
  app.shouldFinishWith("restarted", "info");
});
it("reports helper failures with their diagnostic log", async () => {
  app.withFailedOperation();

  await app.run("restart");

  app.shouldFinishWith("operation.log", "error");
});
it("reports incomplete operations without retrying replacement", async () => {
  await app.restartUntilDeadline();

  app.shouldFinishWith("not confirmed", "error");
  app.shouldNotHaveExecutedCommands();
});
it("shows helper progress when status is requested", async () => {
  app.withPendingOperation();

  await app.run("");

  app.shouldNotify("npm run build", "info");
  app.shouldNotHaveRequestedReplacement();
});
it.each(["0", "65536", "1.5"])("rejects invalid launch port %s", async port => {
  await app.run(`start --port ${port}`);

  app.shouldNotify("port must", "error");
  app.shouldNotHaveRequestedReplacement();
});
