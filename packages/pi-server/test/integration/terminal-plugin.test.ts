import { afterEach, beforeEach, test } from "vitest";
import { TerminalPluginDriver } from "../infra/terminal-plugin-driver.js";

let app: TerminalPluginDriver;
beforeEach(() => { app = new TerminalPluginDriver(); });
afterEach(async () => { await app.dispose(); });

test("Terminal resolves only live public sessions and keeps their shells isolated", async () => {
  await app.start();
  await app.createTwoSessionsInDifferentProjects();

  await app.openTerminal("first");
  await app.openTerminal("second");
  await app.shouldUseNamedProject("first");
  await app.shouldUseNamedProject("second");
  await app.shouldKeepIndependentShells();
  await app.shouldReuseShellOnRepeatedOpen("first");
  await app.shouldRejectUnknownAndRawSessionIds();
  await app.shouldRejectCallerSuppliedCwdAndExecutable();
});

test("Reconnect preserves the shell without replaying uncertain input or accepting stale writes", async () => {
  await app.start();
  await app.createTwoSessionsInDifferentProjects();
  await app.openTerminal("first");
  await app.openTerminal("second");
  await app.startService("first");
  await app.sendInputAndLoseResponse();

  await app.reconnect();

  await app.shouldKeepOriginalShellAndService();
  await app.shouldNotReplayInput();
  await app.restartTerminal("first");
  await app.shouldRejectPreviousGenerationInputAndResize();
  await app.shouldKeepOtherSessionUsable();
});

test("Output reads are bounded and non-destructive without blocking chat or other terminal calls", async () => {
  await app.start();
  await app.createTwoSessionsInDifferentProjects();
  await app.openTerminal("first");
  await app.beginWaitingForOutput();

  await app.shouldCompleteOtherRequestsWhileReadWaits();
  await app.produceOutputBeyondRetentionLimit();

  await app.shouldBoundOutputAndReportHistoryGap();
  await app.shouldPreserveUnicodeAndAnsiAcrossChunks();
  await app.shouldGiveTwoReadersIndependentCursors();
}, 20_000);

for (const action of ["session-close", "session-replace", "plugin-disable", "plugin-restart", "server-shutdown"] as const) {
  test(`Terminal releases its shell and child processes on ${action}`, async () => {
    await app.start();
    await app.createTwoSessionsInDifferentProjects();
    await app.openTerminal("first");
    await app.openTerminal("second");
    await app.startServiceWithStubbornChild("first");
    await app.beginWaitingForOutput();

    await app.endOwner(action);

    await app.shouldReleaseAffectedShellsAndChildren(action);
    await app.shouldSettlePendingReads();
    await app.shouldRespectUnaffectedSessions(action);
  });
}

test("Exiting the shell releases a HUP-ignoring child even after its parent exits immediately", async () => {
  await app.start();
  await app.createTwoSessionsInDifferentProjects();
  await app.openTerminal("first");
  await app.openTerminal("second");

  await app.exitShellWithOrphanedChild();

  await app.shouldReleaseOrphanAndRemainStopped();
  await app.shouldKeepOtherSessionUsable();
});

test("Terminal activation is explicit and a failed shell start can be retried safely", async () => {
  await app.start({ enabled: false });
  await app.createTwoSessionsInDifferentProjects();

  await app.shouldRejectDisabledTerminalCalls();
  await app.enablePlugin();
  await app.failNextShellStart();
  await app.shouldReportStartFailureWithoutLeakingProcesses();
  await app.openTerminal("first");
  await app.shouldUseNamedProject("first");
});
