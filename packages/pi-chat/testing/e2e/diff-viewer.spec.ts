import { test } from "../infra/e2e/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

test("shared expanded review preserves comparison, selection and unsent drafts",async({page})=>{
  const app=await PiChatBrowserDriver.start(page,{projectBranch:"feature"});
  try {
    await app.changes.prepareExpandedReviewChanges();
    await app.sessions.create({responses:[]});
    await app.chat.editDraft("Keep my chat draft");
    await app.changes.open();
    await app.changes.beginCommentDraft("two.ts","Unfinished expanded review");
    await app.changes.chooseFile("two.ts");
    await app.changes.shouldKeepSelected("two.ts");
    await app.changes.rememberScrollPosition();

    await app.panel.expand();

    await app.panel.shouldBeExpanded();
    await app.changes.shouldDefaultToMain();
    await app.changes.shouldKeepSelected("two.ts");
    await app.changes.shouldHaveCommentDraft("Unfinished expanded review");
    await app.changes.shouldKeepScrollPosition();
    await app.panel.restore();

    await app.panel.shouldBeSplit();
    await app.changes.shouldHaveCommentDraft("Unfinished expanded review");
    await app.chat.shouldHaveDraft("Keep my chat draft");
    await app.changes.shouldKeepScrollPosition();
    await app.panel.expand();
    await app.changes.shouldKeepEditorEscapeLocal();
    await app.panel.restoreWithEscape();
    await app.panel.shouldBeSplit();
    await app.changes.shouldKeepSelected("two.ts");
  } finally { await app.dispose(); }
});

test("inline comments survive panel toggles and send one contextual batch without changing the composer",async({page})=>{
  const app=await PiChatBrowserDriver.start(page,{projectBranch:"feature"});
  try {
    await app.changes.prepareChanges();
    const batch=await app.changes.expectedReviewBatch();
    await app.sessions.create({responses:[{...batch,reply:"Feedback received."}]});
    await app.chat.editDraft("Keep my chat draft");
    await app.changes.open();

    await app.changes.beginCommentDraft("one.ts","Unfinished note");
    await app.changes.close();
    await app.changes.open();
    await app.changes.shouldHaveCommentDraft("Unfinished note");
    await app.changes.cancelComment();
    await app.changes.addLineComment("one.ts","Initial note");
    await app.changes.editComment("Initial note","Handle the empty case.");
    await app.changes.addLineComment("two.ts","Keep validation.");
    await app.changes.shouldHaveComments(2);
    await app.changes.close();
    await app.changes.open();
    await app.changes.shouldHaveComments(2);
    await app.changes.filterFiles("one.ts");
    await app.changes.shouldHaveComments(2);
    await app.changes.sendComments();

    await app.changes.shouldClearSubmittedComments();
    await app.changes.shouldShowCompactBatchOnce();
    await app.chat.shouldShowAssistantReply("Feedback received.");
    await app.chat.shouldHaveDraft("Keep my chat draft");
  } finally { await app.dispose(); }
});

test("Markdown preview renders whole revisions and preserves an unsent line comment",async({page})=>{
  const app=await PiChatBrowserDriver.start(page,{projectBranch:"feature"});
  try {
    await app.changes.prepareMarkdownPreviewChanges();
    await app.sessions.create({responses:[]});
    await app.changes.open();
    await app.changes.expandDocsGroup();
    await app.changes.chooseFile("docs/review.md");
    await app.changes.shouldDefaultToMarkdownDiff("docs/review.md");
    await app.changes.shouldShowIconOnlyViews("docs/review.md");
    await app.changes.beginCommentDraft("docs/review.md","Keep this unsent Markdown review");
    await app.changes.rememberMarkdownControls();

    await app.changes.selectMarkdownView("docs/review.md","Preview");
    await app.changes.shouldPreviewWholeMarkdownRevision("docs/review.md","After");
    await app.changes.shouldShowIconOnlyPreviewViews("docs/review.md");
    await app.changes.shouldKeepMarkdownControls();
    await app.changes.shouldDisableWrapInPreview();
    await app.changes.selectMarkdownRevision("docs/review.md","Before");
    await app.changes.shouldPreviewWholeMarkdownRevision("docs/review.md","Before");
    await app.changes.selectMarkdownRevision("docs/review.md","After");
    await app.changes.shouldPreviewWholeMarkdownRevision("docs/review.md","After");
    await app.changes.selectMarkdownView("docs/review.md","Diff");

    await app.changes.shouldRestoreWrap();
    await app.changes.shouldHaveCommentDraft("Keep this unsent Markdown review");
    await app.changes.shouldKeepSelected("docs/review.md");
  } finally { await app.dispose(); }
});

test("file kinds preserve folder structure and filter the continuous diff stream",async({page})=>{
  const app = await PiChatBrowserDriver.start(page,{projectBranch:"feature"});
  try {
    await app.changes.prepareGroupedChanges();
    await app.sessions.create({responses:[]});
    await app.changes.open();

    await app.changes.shouldGroupByKind();
    await app.changes.collapseSourceGroup();
    await app.changes.shouldCollapseNavigationOnly();
    await app.changes.filterFiles("CHECKOUT");
    await app.changes.shouldShowFilteredCheckoutChanges();
    await app.changes.chooseFile("tests/e2e/checkout.spec.ts");
    await app.changes.shouldKeepSelected("tests/e2e/checkout.spec.ts");
    await app.changes.filterFiles("no-matching-path");
    await app.changes.shouldKeepUnmatchedFilterUsable();
    await app.changes.filterFiles("");
    await app.changes.shouldRestoreAllGroupedChanges();
  } finally { await app.dispose(); }
});

test("Changes switches between folders and categories without losing review drafts",async({page})=>{
  const app=await PiChatBrowserDriver.start(page,{projectBranch:"feature"});
  try {
    await app.changes.prepareChanges();
    await app.sessions.create({responses:[]});
    await app.changes.open();
    await app.changes.beginCommentDraft("two.ts","Organization draft");
    await app.changes.chooseFile("two.ts");
    await app.changes.shouldKeepSelected("two.ts");

    await app.changes.shouldSwitchOrganizationWithoutLosingReview();
  } finally {await app.dispose();}
});

test("the full changed-files tree resizes and hides without losing selection or filtering",async({page})=>{
  const app=await PiChatBrowserDriver.start(page,{projectBranch:"feature"});
  try {
    await app.changes.prepareManyChanges();
    await app.sessions.create({responses:[]});
    await app.changes.open();
    await app.panel.expand();

    await app.changes.shouldResizeFullTree();
    await app.changes.shouldHideTreeWithoutLosingFilter();
  } finally {await app.dispose();}
});

test("large comparisons highlight on demand and keep generated files responsive",async({page})=>{
  const app = await PiChatBrowserDriver.start(page,{projectBranch:"feature"});
  try {
    await app.changes.prepareManyChanges();
    await app.sessions.create({responses:[]});
    await app.changes.open();

    await app.changes.shouldDeferOffscreenHighlighting();
    await app.changes.chooseFile("perf-00.ts");
    await app.changes.shouldHighlightSelectedFile();
    await app.changes.shouldDeferOffscreenHighlighting();
    await app.changes.chooseFile("zz-generated.ts");
    await app.changes.shouldKeepGeneratedFileReadable();
    await app.changes.shouldScrollLargeDiffSmoothly();
    await app.changes.close();
    await app.changes.shouldBeClosed();
    await app.changes.shouldUseBundledWorkers();
  } finally { await app.dispose(); }
});

test("narrow Changes panels give content full width and retain selection through overlay navigation",async({page})=>{
  const app=await PiChatBrowserDriver.start(page,{projectBranch:"feature"});
  try {
    await app.changes.prepareChanges();
    await app.sessions.create({responses:[]});
    await app.changes.open();

    await app.changes.shouldUseResponsiveNavigation();
  } finally {await app.dispose();}
});

test("diff readability supports wrapping, fixed gutters and collapsed deleted files",async({page})=>{
  const app = await PiChatBrowserDriver.start(page,{projectBranch:"feature"});
  try {
    await app.changes.prepareLongAndDeletedChanges();
    await app.sessions.create({responses:[]});
    await app.changes.shouldPlaceToggleLast();
    await app.changes.open();

    await app.changes.shouldWrapLongLines();
    await app.changes.shouldUseCompactDiffLabels();
    await app.changes.shouldUseSquareDiffHeaderCorners();
    await app.changes.shouldHighlightSyntax();
    await app.changes.toggleWrapping();
    await app.changes.shouldScrollWithConsistentBackgrounds();
    await app.changes.shouldHighlightSyntax();
    await app.changes.shouldCollapseDeletedFile();
    await app.changes.chooseFile("deleted.ts");
    await app.changes.shouldKeepSelected("deleted.ts");
    await app.changes.expandDeletedFileWithKeyboard();
    await app.changes.shouldHaveNoTooltips();
    await app.changes.shouldRenderHtmlSafely();
  } finally { await app.dispose(); }
});

test("comparison pickers keep the base visible, support keyboard search and limit recent commits",async({page})=>{
  const app = await PiChatBrowserDriver.start(page,{projectBranch:"feature"});
  try {
    await app.changes.preparePickerChoices();
    await app.sessions.create({responses:[]});
    await app.changes.open();

    await app.changes.shouldSearchBranchesWithKeyboard();
    await app.changes.selectCommitMode();
    await app.changes.shouldOfferOnlyFiveRecentCommits();
    await app.changes.chooseCommit("Recent change 2");
    await app.changes.close();
    await app.changes.open();
    await app.changes.shouldRememberCommit("Recent change 2");
  } finally { await app.dispose(); }
});

test("plugin diffs scroll continuously beside chat and support named branch and commit bases",async({page})=>{
  const app = await PiChatBrowserDriver.start(page,{projectBranch:"feature"});
  try {
    await app.changes.prepareChanges();
    await app.sessions.create({responses:[]});
    await app.changes.open();

    await app.changes.shouldShowEveryDiff();
    await app.changes.shouldShowFilePanelsAndHotspots();
    await app.changes.shouldScrollDiffWithoutScrollingChat();
    await app.changes.chooseFile("two.ts");
    await app.changes.shouldKeepSelected("two.ts");
    await app.changes.shouldLeaveChatUsable();

    await app.changes.shouldDefaultToMain();
    await app.changes.shouldShowBeforeAndAfter();
    await app.changes.selectCommitMode();
    await app.changes.shouldShowLatestCommit();
    await app.changes.chooseCommit("Baseline viewer");
    await app.changes.shouldShowInitialCommit();

    await app.changes.close();
    await app.changes.open();
    await app.changes.shouldRememberCommit("Baseline viewer");
    await app.changes.close();
    await app.changes.shouldBeClosed();
    await app.chat.shouldHaveDraft("Draft beside changes");
  } finally { await app.dispose(); }
});
