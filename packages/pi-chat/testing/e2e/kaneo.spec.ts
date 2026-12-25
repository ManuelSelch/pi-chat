import { test } from "../infra/e2e/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

// Existing session/panel drivers exercise real Chat, RPC and Git.
// Only upstream Kaneo HTTP is an isolated fixture; these scenarios do not access real accounts.
let app: PiChatBrowserDriver;

test.beforeEach(async ({ page }) => {
  app = await PiChatBrowserDriver.start(page, { projectName: "kaneo-project", projectBranch: "main" });
  await app.kaneo.prepareService();
});
test.afterEach(async () => { await app?.dispose(); });

test("Start work links the task, prepares a draft and reopens the existing worktree", async () => {
  const prior = await app.sessions.create({ responses: [] });
  await app.kaneo.open();
  await app.kaneo.saveProject("Pi Chat");
  await app.kaneo.selectTask("PIC-42");
  const branch = "pic-42-bring-kaneo-into-the-workspace";
  await app.kaneo.startWork(branch);
  const checkout = await app.sessions.createWorktree({ branch, responses: [] });
  const draft = "Work on PIC-42: Bring Kaneo into the workspace\n\nBrowse project tasks beside the conversation.\n\n## Acceptance criteria\n- One project mapping per repository, including all worktrees.\n- Show Todo, In progress, In review and Backlog.";
  await app.focus.shouldHaveDraft(draft);
  await app.chat.shouldHaveMessageCount(0);
  await app.kaneo.shouldHaveStatusWrites("PIC-42", []);
  await app.sessions.switchTo(prior);
  await app.kaneo.open();
  await app.kaneo.selectTask("PIC-42");
  await app.kaneo.openLinkedWorktree();
  await app.sessions.shouldBeSelected(checkout);
  await app.focus.shouldHaveDraft(draft);
  await app.sessions.shouldHaveCount(2);
});

test("one saved repository project follows new worktrees and survives backend restart", async () => {
  const primary = await app.sessions.create({ responses: [{ prompt: "Save primary session", reply: "Primary session saved" }] });
  await app.chat.sendPrompt("Save primary session");
  await app.chat.shouldShowAssistantReply("Primary session saved");
  await app.kaneo.open();
  await app.kaneo.shouldNeedProject();

  await app.kaneo.saveProject("Pi Chat");

  await app.kaneo.shouldHaveProject("Pi Chat");
  await app.kaneo.shouldShowTasks(["PIC-44", "PIC-42", "PIC-39"]);
  await app.sessions.openWorktreeCreation();
  const worktree = await app.sessions.createWorktree({ branch: "feat/kaneo-panel", responses: [{ prompt: "Save worktree session", reply: "Worktree session saved" }] });
  await app.chat.sendPrompt("Save worktree session");
  await app.chat.shouldShowAssistantReply("Worktree session saved");
  await app.kaneo.open();
  await app.kaneo.shouldHaveProject("Pi Chat");
  await app.kaneo.shouldShowTasks(["PIC-44", "PIC-42", "PIC-39"]);

  await app.restartBackend();
  await app.sessions.resumeSaved(primary);
  await app.kaneo.open();
  await app.kaneo.shouldHaveProject("Pi Chat");
  await app.sessions.resumeSaved(worktree);
  await app.kaneo.open();
  await app.kaneo.shouldHaveProject("Pi Chat");
  await app.kaneo.shouldShowTasks(["PIC-44", "PIC-42", "PIC-39"]);
});

test("saving from a worktree updates sibling sessions without changing another repository", async () => {
  const primary = await app.sessions.create({ responses: [] });
  await app.kaneo.open();
  await app.kaneo.saveProject("Pi Chat");
  await app.sessions.openWorktreeCreation();
  const worktree = await app.sessions.createWorktree({ branch: "feat/project-mapping", responses: [] });
  await app.kaneo.open();

  await app.kaneo.saveProject("StudioPilot");

  await app.sessions.switchTo(primary);
  await app.kaneo.open();
  await app.kaneo.shouldHaveProject("StudioPilot");
  await app.kaneo.shouldShowOnlyTasks(["STU-18"]);
  const independent = await app.sessions.createInIndependentRepository({ repositoryName: "separate-project", responses: [] });
  await app.kaneo.open();
  await app.kaneo.shouldNeedProject();
  await app.kaneo.saveProject("Pi Chat");
  await app.sessions.switchTo(worktree);
  await app.kaneo.open();
  await app.kaneo.shouldHaveProject("StudioPilot");
  await app.sessions.switchTo(independent);
  await app.kaneo.open();
  await app.kaneo.shouldHaveProject("Pi Chat");
});

test("late project responses cannot replace the viewed session's task list", async () => {
  const first = await app.sessions.create({ responses: [] });
  await app.kaneo.open();
  await app.kaneo.saveProject("Pi Chat");
  const second = await app.sessions.createInIndependentRepository({ repositoryName: "parallel-project", responses: [] });
  await app.kaneo.open();
  await app.kaneo.saveProject("StudioPilot");
  await app.sessions.switchTo(first);
  await app.kaneo.open();
  await app.kaneo.holdNextTasks("Pi Chat");

  await app.kaneo.refresh();
  await app.kaneo.shouldHavePendingTasks("Pi Chat");
  await app.sessions.switchTo(second);
  await app.kaneo.open();
  await app.kaneo.shouldShowOnlyTasks(["STU-18"]);
  await app.kaneo.releaseTasks("Pi Chat");

  await app.kaneo.shouldHaveProject("StudioPilot");
  await app.kaneo.shouldShowOnlyTasks(["STU-18"]);
  await app.sessions.switchTo(first);
  await app.kaneo.open();
  await app.kaneo.shouldShowTasks(["PIC-44", "PIC-42", "PIC-39"]);
});

test("subtasks stay in their status groups with parent context, including when searching", async () => {
  await app.kaneo.prepareSubtasks();
  await app.sessions.create({ responses: [] });
  await app.kaneo.open();
  await app.kaneo.saveProject("Pi Chat");

  await app.kaneo.shouldHaveGroup("Todo", 2, true);
  await app.kaneo.shouldShowSubtask("PIC-44", "PIC-42", "Todo");
  await app.kaneo.shouldNotShowTaskIn("PIC-49", "In progress");
  await app.kaneo.shouldHaveGroup("Done", 1, false);
  await app.kaneo.toggleGroup("Done");
  await app.kaneo.shouldShowSubtask("PIC-49", "PIC-42", "Done");
  await app.kaneo.toggleGroup("Done");

  await app.kaneo.search("compact task rows");
  await app.kaneo.shouldShowSubtask("PIC-49", "PIC-42", "Done");
  await app.kaneo.selectTask("PIC-49");
  await app.kaneo.shouldShowDetails({ title: "Check compact task rows and make sure long titles wrap when the sidebar is narrow", status: "Done", description: "Verify the task panel layout.", assignee: "Manuel", criteria: [] });
});

test("task IDs and titles are inline when they fit and stack in a narrow panel", async () => {
  await app.kaneo.prepareSubtasks();
  await app.browser.setViewport(1280);
  await app.sessions.create({ responses: [] });
  await app.kaneo.open();
  await app.kaneo.saveProject("Pi Chat");
  await app.panel.expand();
  await app.kaneo.toggleGroup("Done");
  await app.kaneo.shouldLayOutTaskLabel("PIC-49", "inline");

  await app.browser.setViewport(320);
  await app.kaneo.shouldLayOutTaskLabel("PIC-49", "stacked");
});

test("grouped tasks expose searchable details and comments without changing Kaneo", async () => {
  await app.sessions.create({ responses: [] });
  await app.kaneo.open();
  await app.kaneo.saveProject("Pi Chat");

  await app.kaneo.shouldHaveCompactRows();
  await app.kaneo.shouldHaveGroup("Todo", 2, true);
  await app.kaneo.shouldHaveGroup("In progress", 1, true);
  await app.kaneo.shouldHaveGroup("In review", 1, true);
  await app.kaneo.shouldHaveGroup("Backlog", 2, false);
  await app.kaneo.toggleGroup("Backlog");
  await app.kaneo.shouldShowTasks(["PIC-47", "PIC-48"]);
  await app.kaneo.search("PIC-42");
  await app.kaneo.shouldShowSearchResults(["PIC-42"]);
  await app.kaneo.search("source links");
  await app.kaneo.shouldShowSearchResults(["PIC-39"]);
  await app.kaneo.search("");
  await app.kaneo.selectTask("PIC-42");

  await app.kaneo.shouldShowDetails({
    title: "Bring Kaneo into the workspace", status: "In progress", assignee: "Manuel",
    description: "Browse project tasks beside the conversation.",
    criteria: ["One project mapping per repository, including all worktrees.", "Show Todo, In progress, In review and Backlog."],
  });
  await app.kaneo.copyWorktreeName();
  await app.kaneo.shouldHaveCopiedWorktreeName("pic-42-bring-kaneo-into-the-workspace");
  await app.kaneo.openComments();
  await app.kaneo.shouldShowComment("Manuel", "Keep it compact. Backlog can stay collapsed until I need it.");
  await app.kaneo.backToList();
  await app.kaneo.shouldShowTasks(["PIC-44", "PIC-42", "PIC-39"]);
  await app.kaneo.shouldUseReadOnlyHostConnection();
});

test("advance from Todo to Done on the board, then reopen from details", async () => {
  await app.sessions.create({ responses: [] });
  await app.kaneo.open();
  await app.kaneo.saveProject("Pi Chat");

  await app.kaneo.failNextStatusChange();
  await app.kaneo.advance("PIC-44", "In progress");
  await app.kaneo.shouldShowStatusError();
  await app.kaneo.shouldShowTaskIn("PIC-44", "Todo");

  await app.kaneo.advance("PIC-44", "In progress");
  await app.kaneo.shouldShowTaskIn("PIC-44", "In progress");
  await app.kaneo.advance("PIC-44", "In review");
  await app.kaneo.shouldShowTaskIn("PIC-44", "In review");
  await app.kaneo.advance("PIC-44", "Done");
  await app.kaneo.shouldHaveGroup("Done", 1, false);
  await app.kaneo.refresh();
  await app.kaneo.toggleGroup("Done");
  await app.kaneo.shouldShowTaskIn("PIC-44", "Done");

  await app.kaneo.selectTask("PIC-44");
  await app.kaneo.changeStatus("Done", "Todo");
  await app.kaneo.backToList();
  await app.kaneo.shouldShowTaskIn("PIC-44", "Todo");
  await app.kaneo.shouldHaveStatusWrites("PIC-44", ["in-progress", "in-progress", "in-review", "done", "todo"]);
});

for (const status of [401, 503] as const) {
  test(`Kaneo read failure ${status} preserves mapping and recovers through Retry`, async () => {
    await app.sessions.create({ responses: [] });
    await app.kaneo.open();
    await app.kaneo.saveProject("Pi Chat");
    await app.kaneo.failNextRead(status);

    await app.kaneo.refresh();

    await app.kaneo.shouldShowReadError(status);
    await app.kaneo.shouldHaveProject("Pi Chat");
    await app.kaneo.restoreService();
    await app.kaneo.retry();
    await app.kaneo.shouldShowTasks(["PIC-44", "PIC-42", "PIC-39"]);
    await app.kaneo.shouldUseReadOnlyHostConnection();
  });
}

test("an empty project stays mapped and refresh picks up newly available tasks", async () => {
  await app.sessions.create({ responses: [] });
  await app.kaneo.emptyProject("Pi Chat");
  await app.kaneo.open();
  await app.kaneo.saveProject("Pi Chat");

  await app.kaneo.shouldShowEmptyProject();
  await app.kaneo.shouldHaveProject("Pi Chat");
  await app.kaneo.restoreService();
  await app.kaneo.refresh();

  await app.kaneo.shouldShowTasks(["PIC-44", "PIC-42", "PIC-39"]);
});

test("Tasks shares existing panel tabs and plugin toggles preserve the chat draft", async () => {
  await app.browser.setViewport(671);
  const session = await app.sessions.create({ responses: [] });
  await app.chat.editDraft("Keep this chat draft");
  await app.kaneo.open();
  await app.kaneo.saveProject("Pi Chat");
  await app.panel.shouldSelect("Tasks");
  await app.kaneo.shouldHaveTabCount(1);

  await app.files.open();
  await app.panel.shouldSelect("Files");
  await app.kaneo.open();
  await app.panel.shouldSelect("Tasks");
  await app.panel.toggle();
  await app.chat.shouldHaveDraft("Keep this chat draft");
  await app.settings.open();
  await app.settings.setPluginEnabled("Kaneo", false);
  await app.settings.close();

  await app.kaneo.shouldHaveTabCount(0);
  await app.sessions.shouldBeSelected(session);
  await app.chat.shouldHaveDraft("Keep this chat draft");
  await app.settings.open();
  await app.settings.setPluginEnabled("Kaneo", true);
  await app.settings.close();
  await app.kaneo.open();

  await app.kaneo.shouldHaveTabCount(1);
  await app.kaneo.shouldHaveProject("Pi Chat");
  await app.kaneo.shouldShowTasks(["PIC-44", "PIC-42", "PIC-39"]);
});
