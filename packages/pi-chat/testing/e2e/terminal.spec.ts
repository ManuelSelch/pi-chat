import { test } from "../infra/e2e/coverage/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

// Draft revision 1: terminal operations explicitly throw until scenario approval.
let app: PiChatBrowserDriver;
test.beforeEach(async ({ page }) => {
  app = await PiChatBrowserDriver.start(page);
  await app.settings.open();
  await app.settings.setPluginEnabled("Terminal", true);
  await app.settings.close();
});
test.afterEach(async () => { await app.dispose(); });

test("Terminal opens a real shell in the session project with a compact prompt", async () => {
  await app.sessions.create({ responses: [] });
  await app.chat.editDraft("Keep my chat draft");

  await app.terminal.open();

  await app.terminal.shouldHaveCompactPrompt();
  await app.terminal.shouldRunInSessionProject();
  await app.terminal.run("printf 'terminal-ready\\n'");
  await app.terminal.shouldShowOutputLine("terminal-ready");
  await app.terminal.pasteAndRun("printf 'pasted-command\\n'");
  await app.terminal.shouldShowOutputLine("pasted-command");
  await app.terminal.shouldCopyOutputLine("pasted-command");
  await app.chat.shouldHaveDraft("Keep my chat draft");
});

test("A development service survives panel navigation, session switching and browser reload", async () => {
  const first = await app.sessions.create({ responses: [] });
  await app.terminal.open();
  await app.terminal.startService("first-service");
  await app.terminal.shouldServe("first-service");
  await app.terminal.rememberShellIdentity();
  await app.terminal.setSessionEnvironment("first");

  await app.files.open();
  await app.terminal.open();
  await app.panel.toggle();
  await app.panel.shouldBeClosed();
  await app.terminal.shouldServe("first-service");
  await app.terminal.open();

  const second = await app.sessions.create({ responses: [] });
  await app.terminal.open();
  await app.terminal.shouldHaveFreshSessionEnvironment();
  await app.terminal.shouldRunInSessionProject();
  await app.terminal.run("printf 'second-session\\n'");
  await app.terminal.shouldShowOutputLine("second-session");

  await app.sessions.switchTo(first);
  await app.terminal.open();
  await app.terminal.shouldKeepShellIdentity();
  await app.terminal.shouldServe("first-service");
  await app.terminal.shouldKeepSessionEnvironment("first");

  await app.browser.reload();
  await app.sessions.switchTo(first);
  await app.terminal.open();
  await app.terminal.shouldKeepShellIdentity();
  await app.terminal.shouldServe("first-service");
  await app.sessions.switchTo(second);
  await app.terminal.open();
  await app.terminal.shouldShowOutputLine("second-session");
});

test("Nano edits and saves a real file while the terminal follows panel resizing", async () => {
  await app.sessions.create({ responses: [] });
  await app.terminal.open();
  await app.terminal.openNano("terminal-note.txt");
  await app.terminal.typeInEditor("Edited inside Pi Chat");

  await app.panel.expand();
  await app.terminal.shouldFitPanel();
  await app.terminal.pressInEditor("Escape");
  await app.terminal.shouldKeepEditorOpenAndPanelExpanded();
  await app.panel.restore();
  await app.terminal.shouldFitPanel();
  await app.browser.setViewport(390, 844);
  await app.terminal.shouldFitPanel();

  await app.terminal.saveAndExitNano();
  await app.terminal.shouldHaveSavedFile("terminal-note.txt", "Edited inside Pi Chat\n");
  await app.terminal.run("cat terminal-note.txt");
  await app.terminal.shouldShowOutputLine("Edited inside Pi Chat");
});

test("Stop and restart require confirmation and release the shell and its service", async () => {
  await app.sessions.create({ responses: [] });
  await app.terminal.open();
  await app.terminal.startService("lifecycle-service");
  await app.terminal.rememberShellIdentity();

  await app.terminal.requestRestart();
  await app.terminal.shouldHaveCompactRestartConfirmation();
  await app.terminal.cancelConfirmation();
  await app.terminal.shouldKeepShellIdentity();
  await app.terminal.shouldServe("lifecycle-service");
  await app.terminal.requestRestart();
  await app.terminal.dismissConfirmationOutside();
  await app.terminal.shouldServe("lifecycle-service");
  await app.terminal.requestRestart();
  await app.terminal.confirmRestart();
  await app.terminal.shouldHaveNewShellIdentity();
  await app.terminal.shouldHaveCompactPrompt();
  await app.terminal.shouldHaveReleasedService("lifecycle-service");

  await app.terminal.startService("stop-service");
  await app.terminal.requestStop();
  await app.terminal.cancelConfirmation();
  await app.terminal.shouldServe("stop-service");
  await app.terminal.requestStop();
  await app.terminal.confirmStop();
  await app.terminal.shouldBeStopped();
  await app.terminal.shouldHaveReleasedService("stop-service");
  await app.files.open();
  await app.terminal.open();
  await app.terminal.shouldBeStopped();
  await app.terminal.start();
  await app.terminal.shouldHaveCompactPrompt();
});

test("Ctrl+C reaches the foreground terminal job without interrupting Pi", async () => {
  await app.sessions.create({ responses: [{ prompt: "Keep working", reply: "Still working", hold: true }] });
  await app.chat.sendPrompt("Keep working");
  await app.chat.shouldBeSteering();
  await app.terminal.open();
  await app.terminal.startForegroundService("foreground-service");

  await app.terminal.interrupt();

  await app.terminal.shouldHaveReleasedService("foreground-service");
  await app.terminal.shouldAcceptCommands();
  await app.chat.shouldBeSteering();
  await app.terminal.run("exit");
  await app.terminal.shouldBeStopped();
  await app.terminal.start();
  await app.terminal.shouldHaveCompactPrompt();
});
