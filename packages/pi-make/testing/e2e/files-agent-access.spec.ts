import { test } from "../infra/e2e/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

const open = { name: "files_open", args: { path: "README.md", line: 10 } };
const see = { name: "files_see", args: {} };

test("agent opens README beside the same chat and cannot see the selection until granted", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    await app.files.prepareAgentReadme();
    const session = await app.sessions.create({ responses: [
      { prompt: "Try opening the README with defaults", reply: "Default access checked.", tool: open },
      { prompt: "Open README.md at line 10", reply: "Open request finished.", tool: open },
      { prompt: "What did I select?", reply: "First selection request finished.", tool: see, hold: true },
      { prompt: "Read my selection now", reply: "Second selection request finished.", tool: see, hold: true },
    ] });
    await app.chat.sendPrompt("Try opening the README with defaults");
    await app.files.shouldReportAgentResult("Files Open is off.");
    await app.files.shouldNotOpen();
    await app.chat.shouldBeIdle();

    await app.settings.open();
    await app.settings.setFilesAccess("Open", true);
    await app.settings.setFilesAccess("See", false);
    await app.settings.close();

    await app.chat.sendPrompt("Open README.md at line 10");
    await app.files.shouldReportAgentResult("Opened in Files.");
    await app.files.shouldShowLineTarget("README.md", 10);
    await app.files.shouldNotInterruptComposer();
    await app.sessions.shouldBeSelected(session);
    await app.chat.shouldBeIdle();
    await app.sessions.rememberSavedSessions();

    await app.chat.sendPrompt("What did I select?");
    await app.files.selectReadmePhrase();
    await app.sessions.releaseResponse(session);
    await app.files.shouldReportAgentResult("Files See is off.");
    await app.chat.shouldBeIdle();

    await app.settings.open();
    await app.settings.setFilesAccess("See", true);
    await app.settings.close();
    await app.chat.sendPrompt("Read my selection now");
    await app.files.selectReadmePhrase();
    await app.sessions.releaseResponse(session);
    await app.files.shouldReportAgentResult("Selected README phrase");
  } finally { await app.dispose(); }
});

test("agent reports no active view instead of opening Files in another conversation", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    await app.files.prepareAgentReadme();
    const origin = await app.sessions.create({ responses: [
      { prompt: "Keep this conversation", reply: "Conversation saved." },
      { prompt: "Open README.md at line 10", reply: "Open request finished.", tool: open, hold: true },
    ] });
    await app.chat.sendPrompt("Keep this conversation");
    await app.chat.shouldShowAssistantReply("Conversation saved.");
    await app.chat.shouldBeIdle();
    await app.sessions.rememberSavedSessions();
    await app.settings.open();
    await app.settings.setFilesAccess("Open", true);
    await app.settings.close();

    await app.chat.sendPrompt("Open README.md at line 10");
    const other = await app.sessions.create({ responses: [] });
    await app.sessions.releaseResponse(origin);

    await app.files.shouldReportAgentResult("No active view.");
    await app.sessions.shouldBeSelected(other);
    await app.files.shouldNotOpen();
  } finally { await app.dispose(); }
});
