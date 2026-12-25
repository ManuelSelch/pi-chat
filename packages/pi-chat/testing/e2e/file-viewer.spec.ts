import {test} from "../infra/e2e/fixtures.js";
import {PiChatBrowserDriver} from "../infra/e2e/pi-chat-browser-driver.js";

test("Files opens in place; explicit tabs preserve drafts and returning restores the workspace",async({page})=>{
  const app=await PiChatBrowserDriver.start(page);
  try {
    await app.files.prepareScrollableFiles();
    await app.sessions.create({responses:[]});
    await app.files.open();
    await app.files.shouldShowEmptyWorkspace();
    await app.files.chooseSource();
    await app.files.shouldOpenInFiles("src/main.ts");
    await app.files.shouldNotHaveTab("src/main.ts");
    await app.files.openInTab("src/main.ts");
    await app.files.beginComment("Keep this draft");
    await app.files.switchToReadme();
    await app.files.shouldOpenInFiles("README.md");
    await app.files.shouldNotHaveTab("README.md");
    await app.files.rememberTreeScroll();
    await app.files.switchPanelTabs("src/main.ts",true);
    await app.files.shouldHaveDraft("Keep this draft");
    await app.files.shouldRememberTreeScroll();
    await app.files.closeFileTab("src/main.ts");
    await app.files.shouldNotHaveTab("src/main.ts");
    await app.files.shouldOpenInFiles("README.md");
    await app.files.chooseSource();
    await app.files.shouldHaveDraft("Keep this draft");
  } finally {await app.dispose();}
});

test("transcript file links open Files, scroll to line ranges and retain drafts",async({page})=>{
  const app=await PiChatBrowserDriver.start(page);
  try {
    await app.files.prepareLinkedFiles();
    const reply=app.files.linkedFileReply();
    await app.sessions.create({responses:[{prompt:"Show file links",reply}]});
    await app.chat.sendPrompt("Show file links");
    await app.files.followTranscriptLink("Source line");
    await app.files.shouldShowLineTarget("src/main.ts",2);

    await app.files.beginComment("Keep linked review");
    await app.files.followTranscriptLink("Long range");
    await app.files.shouldShowLineTarget("src/long.ts",90,92);
    await app.files.scrollLinkedSourceAway();
    await app.files.followTranscriptLink("Long range");
    await app.files.shouldShowLineTarget("src/long.ts",90,92);
    await app.files.followTranscriptLink("Absolute source");
    await app.files.shouldShowLineTarget("src/main.ts",1);
    await app.files.shouldHaveDraft("Keep linked review");
    await app.files.followTranscriptLink("Whole file");
    await app.files.shouldShowNoLineTarget("src/main.ts");
  } finally {await app.dispose();}
});
test("transcript file link failures stay in Files without an OS-opening fallback",async({page})=>{
  const app=await PiChatBrowserDriver.start(page);
  try {
    await app.files.prepareLinkedFiles();
    const reply=app.files.linkedFileReply();
    await app.sessions.create({responses:[{prompt:"Show file links",reply}]});
    await app.chat.sendPrompt("Show file links");

    await app.files.followTranscriptLink("Missing file");
    await app.files.shouldShowLinkError("no longer exists");
    await app.files.followTranscriptLink("PDF");
    await app.files.shouldShowLinkError("Only UTF-8 text");
    await app.files.followTranscriptLink("Image");
    await app.files.shouldShowLinkError("Only UTF-8 text");
    await app.files.followTranscriptLink("Outside project");
    await app.files.shouldShowLinkError("outside the session project");
    await app.files.followTranscriptLink("Invalid line");
    await app.files.shouldShowLinkError("outside the available lines");
  } finally {await app.dispose();}
});

test("file tree and inline review survive navigation and deliver one batch without touching the composer",async({page})=>{
  const app=await PiChatBrowserDriver.start(page);
  try {
    await app.files.prepareFiles();
    const batch=await app.files.expectedReviewBatch();
    await app.sessions.create({responses:[{...batch,reply:"File feedback received."}]});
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
    await app.files.beginGutterComment("Handle the empty case.","docs/guide.md");
    await app.files.rememberHeaderControls();
    await app.files.selectMarkdownView("Preview");

    await app.files.shouldRenderWholeDocument("docs/guide.md");
    await app.files.shouldDisableWrappingInPreview();
    await app.files.shouldKeepHeaderControls();

    await app.files.selectMarkdownView("Source");
    await app.files.shouldRestoreSourceActions();
    await app.files.shouldHaveDraft("Handle the empty case.");
    await app.files.switchPanelTabs("docs/guide.md");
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
test("Files filters the whole project without switching to categories or losing the draft",async({page})=>{
  const app=await PiChatBrowserDriver.start(page);
  try {
    await app.files.prepareExplorerFiles();
    await app.sessions.create({responses:[]});
    await app.files.open();
    await app.files.chooseSource();
    await app.files.beginComment("Keep filter draft");

    await app.files.filterFiles("TESTS/MAIN");
    await app.files.shouldShowFilteredProjectFiles();
    await app.files.shouldHaveDraft("Keep filter draft");
    await app.files.switchPanelTabs();

    await app.files.shouldRememberFilter("TESTS/MAIN");
    await app.files.shouldHaveDraft("Keep filter draft");
  } finally {await app.dispose();}
});
test("Files keeps a slim rail beside its docked tree and narrow overlay",async({page})=>{
  const app=await PiChatBrowserDriver.start(page);
  try {
    await app.files.prepareFiles();
    await app.sessions.create({responses:[]});
    await app.files.open();
    await app.files.chooseSource();
    await app.panel.expand();
    await app.panel.shouldBeExpanded();
    await app.files.shouldResizeTreeWithKeyboard();
    await app.files.shouldHideAndRestoreWideTree();
    await app.files.shouldUseOverlayAtMediumWidth();
    await app.panel.restore();
    await app.panel.shouldBeSplit();
    await app.files.shouldKeepSourceReadableInCompactView();
  } finally {await app.dispose();}
});
