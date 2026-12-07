import {test} from "../infra/e2e/coverage/fixtures.js";
import {PiChatBrowserDriver} from "../infra/e2e/pi-chat-browser-driver.js";

test("file tree and inline review survive navigation and deliver one batch without touching the composer",async({page})=>{
  const app=await PiChatBrowserDriver.start(page);
  try {
    await app.files.prepareFiles();
    const batch=await app.files.expectedReviewBatch();
    await app.sessions.create({responses:[{prompt:batch,reply:"File feedback received."}]});
    await app.chat.editDraft("Keep this chat draft");
    await app.files.open();
    await app.files.chooseSource();
    await app.files.shouldShowHighlightedSource();
    await app.files.beginComment("Handle empty values.");
    await app.files.switchToReadme();
    await app.files.chooseSource();
    await app.files.shouldHaveDraft("Handle empty values.");
    await app.files.close();
    await app.files.open();
    await app.files.shouldHaveDraft("Handle empty values.");
    await app.files.saveComment();
    await app.files.switchPanelTabs();
    await app.files.shouldHaveComment("Handle empty values.");

    await app.files.sendComments();

    await app.files.shouldClearCommentsAndShowBatchOnce();
    await app.chat.shouldShowAssistantReply("File feedback received.");
    await app.chat.shouldHaveDraft("Keep this chat draft");
  } finally {await app.dispose();}
});
test("stale and missing files retain comments, and unsupported files show an actionable error",async({page})=>{
  const app=await PiChatBrowserDriver.start(page);
  try {
    await app.files.prepareFiles();
    await app.sessions.create({responses:[]});
    await app.files.open();
    await app.files.chooseSource();
    await app.files.beginComment("Keep this review");
    await app.files.saveComment();

    await app.files.changeSource();
    await app.files.sendComments();

    await app.files.shouldBlockStaleComments();
    await app.files.removeOutdatedComment();
    await app.files.removeSourceAndRefresh();
    await app.files.shouldShowMissingFile();
    await app.files.chooseBinaryAndCheckError();
  } finally {await app.dispose();}
});
test("Markdown files render the complete document in Preview while source comments stay intact",async({page})=>{
  const app=await PiChatBrowserDriver.start(page);
  try {
    await app.files.prepareMarkdownPreviewFiles();
    await app.sessions.create({responses:[]});
    await app.files.open();
    await app.files.chooseGuide();

    await app.files.shouldDefaultToSource("docs/guide.md");
    await app.files.beginFirstLineComment("Handle the empty case.");
    await app.files.rememberHeaderControls();
    await app.files.selectMarkdownView("Preview");

    await app.files.shouldRenderWholeDocument("docs/guide.md");
    await app.files.shouldDisableSourceCommentAction();
    await app.files.shouldHideSourceOnlyActions();
    await app.files.shouldKeepHeaderControls();

    await app.files.selectMarkdownView("Source");
    await app.files.shouldRestoreSourceActions();
    await app.files.shouldHaveDraft("Handle the empty case.");
    await app.files.switchPanelTabs();
    await app.files.shouldHaveDraft("Handle the empty case.");
  } finally {await app.dispose();}
});
test("Files hides hidden and ignored noise and distinguishes source, tests and docs",async({page})=>{
  const app=await PiChatBrowserDriver.start(page);
  try {
    await app.files.prepareExplorerFiles();
    await app.sessions.create({responses:[]});
    await app.files.open();
    await app.files.chooseSource();

    await app.files.shouldShowCleanCompactExplorer();
  } finally {await app.dispose();}
});
test("Files discovers categories on demand and preserves the open file and draft through organization and tab changes",async({page})=>{
  const app=await PiChatBrowserDriver.start(page);
  try {
    await app.files.prepareExplorerFiles();
    await app.sessions.create({responses:[]});
    await app.files.open();
    await app.files.chooseSource();
    await app.files.beginComment("Keep category draft");

    await app.files.useCategories();
    await app.files.shouldShowWholeProjectCategories();
    await app.files.shouldHaveDraft("Keep category draft");
    await app.files.useFolders();
    await app.files.shouldHaveDraft("Keep category draft");
    await app.files.useCategories();
    await app.files.switchPanelTabs();

    await app.files.shouldRememberCategories();
    await app.files.shouldHaveDraft("Keep category draft");
  } finally {await app.dispose();}
});
test("Files expands and gives source full width with overlay navigation on narrow panels",async({page})=>{
  const app=await PiChatBrowserDriver.start(page);
  try {
    await app.files.prepareFiles();
    await app.sessions.create({responses:[]});
    await app.files.open();
    await app.files.chooseSource();
    await app.panel.expand();
    await app.panel.shouldBeExpanded();
    await app.panel.restore();
    await app.panel.shouldBeSplit();
    await app.files.shouldKeepSourceReadableInCompactView();
  } finally {await app.dispose();}
});
