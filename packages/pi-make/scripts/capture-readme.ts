import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium, expect, type Locator } from "@playwright/test";
import { resolveNpmCli } from "../src/shared/node/npm-command.js";

// Resolve independently of the invoking shell's cwd. SDK imports happen only AFTER isolation.
const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
const outputIndex = process.argv.indexOf("--output");
if (process.argv.includes("--help")) {
  console.log("Usage: npm run capture:readme -- [--output <directory>] [--skip-build]\nDefaults to docs/images/showcase. Requires Playwright Chromium; no provider credentials needed.");
  process.exit(0);
}
if (outputIndex >= 0 && (!process.argv[outputIndex + 1] || process.argv[outputIndex + 1].startsWith("--")))
  throw new Error("--output requires a directory");
const output = resolve(outputIndex < 0 ? "docs/images/showcase" : process.argv[outputIndex + 1]);
if (!process.argv.includes("--skip-build")) {
  const result = spawnSync(process.execPath, [resolveNpmCli(), "run", "build"], { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
const agentDir = await mkdtemp(join(tmpdir(), "pi-chat-showcase-agent-"));
process.env.PI_CODING_AGENT_DIR = agentDir;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
let app: { dispose(): Promise<void> } | undefined;
const widgetConfig = join(agentDir, "project-widgets.json");
process.env.PI_CHAT_PROJECT_WIDGETS_FILE = widgetConfig;

try {
  const { PiChatBrowserDriver } = await import("../testing/infra/e2e/pi-chat-browser-driver.js");
  const { showcaseExtension, reviewPrompt, reviewReply, skill, dashboardName } = await import("./readme-showcase/fixtures.js");
  browser = await chromium.launch({ headless: true });
  const viewport = { width: 1440, height: 800 };
  const workspaceViewport = { width: 1920, height: 1080 };
  const changesViewport = { width: 1680, height: 760 };
  const context = await browser.newContext({ viewport: workspaceViewport, deviceScaleFactor: 2, colorScheme: "dark", reducedMotion: "reduce", locale: "en-US", timezoneId: "UTC" });
  await context.addInitScript(() => {
    // Demo profiles only. The capture opens the picker but never connects to these origins.
    if (window.parent !== window) return;
    localStorage.setItem("pi-chat:savedServers", JSON.stringify({ profiles: [
      { name: "Linux build host", origin: "https://build.example" },
      { name: "Team dev server", origin: "https://dev.example" },
    ] }));
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(20_000);
  const driver = await PiChatBrowserDriver.start(page, { projectName: "pi-chat-demo", extensions: [showcaseExtension(widgetConfig)] });
  app = driver;
  await mkdir(output, { recursive: true });
  // Invalidate a previous run's success marker before writing any new captures.
  await rm(join(output, "manifest.json"), { force: true });
  const files: string[] = [];
  const screenshot = async (name: string, target?: Locator) => {
    await page.evaluate(async () => { await document.fonts.ready; });
    await page.mouse.move(0, 0);
    await page.evaluate(() => window.scrollTo(0, 0));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    if (errors.length) throw new Error(`Browser errors: ${errors.join("; ")}`);
    const path = join(output, `${name}.png`);
    const options = { path, animations: "disabled" as const, caret: "hide" as const };
    if (target) {
      await expect(target).toBeVisible();
      await expect(target).toBeInViewport({ ratio: 1 });
      await target.screenshot(options);
    } else await page.screenshot(options);
    files.push(`${name}.png`);
    console.log(`Captured ${name}`);
  };

  const review = await driver.sessions.create({ projectName: "retry-review", skills: [skill], responses: [{ prompt: reviewPrompt, reply: reviewReply, readSkill: skill.name }] });
  await driver.chat.sendPrompt(reviewPrompt);
  await driver.chat.shouldBeIdle();
  await expect(page.getByRole("heading", { name: "Keep retries in the same session" })).toBeVisible();
  await expect(page.getByTestId("tool-card")).toHaveCount(1);
  await expect(page.getByTestId("tool-card")).toHaveClass(/success/);
  await page.getByTestId("tool-group").locator(":scope > summary").click();
  await expect(page.getByTestId("tool-card")).toBeVisible();
  await expect(page.locator("pre code .hljs-keyword").first()).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
  await driver.theme.shouldFollowSystemAppearance("dark");
  await driver.files.followTranscriptLink("Review the source");
  await driver.files.shouldShowLineTarget("src/main.ts", 2);
  await driver.files.beginComment("Keep the session-bound client outside the retry loop.");
  await driver.files.shouldHaveDraft("Keep the session-bound client outside the retry loop.");
  await expect(page.getByRole("region", { name: "Source for src/main.ts", exact: true })).toContainText("shouldRetry");
  await screenshot("workspace");
  await driver.files.close();

  await driver.changes.open();
  await page.getByRole("button", { name: "Expand side panel", exact: true }).click();
  await driver.changes.addLineComment("src/main.ts", "Preserve the session client and bound transient retries.");
  await page.setViewportSize(changesViewport);
  const reviewPanel = page.getByRole("complementary", { name: "Side panel", exact: true });
  const showFileTree = reviewPanel.getByRole("button", { name: "Show file tree", exact: true });
  if (await showFileTree.isVisible()) await showFileTree.click();
  await expect(reviewPanel.getByRole("separator", { name: "Resize file tree", exact: true })).toBeVisible();
  const changedFiles = reviewPanel.getByRole("navigation", { name: "Changed files", exact: true });
  await expect(changedFiles.getByRole("button", { name: "src/main.ts", exact: true })).toBeVisible();
  await expect(reviewPanel.getByText("Preserve the session client and bound transient retries.", { exact: true })).toBeVisible();
  await screenshot("changes", reviewPanel);
  await page.setViewportSize(viewport);
  await page.getByRole("button", { name: "Restore split view", exact: true }).click();
  await driver.changes.close();

  await driver.chat.sendPrompt("/showcase-question ");
  const prompt = page.getByRole("dialog", { name: "Review the retry strategy", exact: true });
  await expect(prompt).toBeVisible();
  await driver.prompts.choose("Review the retry strategy", "Reuse the session client");
  await driver.prompts.shouldHaveChoice("Review the retry strategy", "Reuse the session client");
  await screenshot("native-prompt", prompt);
  await driver.prompts.minimize("Review the retry strategy");
  await driver.prompts.reopen("Review the retry strategy");
  await driver.prompts.shouldHaveChoice("Review the retry strategy", "Reuse the session client");
  await driver.prompts.minimize("Review the retry strategy");
  await driver.prompts.stop();
  await driver.waitUntilReady();

  await driver.sessions.close(review);
  await driver.sessions.openHomeWorktreeCreation();
  const worktree = page.getByRole("dialog", { name: "New worktree", exact: true });
  const branch = "fix/retry-dashboard";
  await worktree.getByRole("textbox", { name: "Branch name" }).fill(branch);
  await expect(worktree.getByRole("button", { name: "Choose repository" })).toHaveText("retry-review");
  await expect(worktree.getByRole("button", { name: "Create & open" })).toBeEnabled();
  await screenshot("worktrees", worktree);
  const dashboardPrompt = "What should I check in the retry dashboard?";
  const dashboardReply = `## Verify the retry behavior\n\nOpen **${dashboardName}** to run a health check in this worktree.\n\n- Confirm retries reuse the same session client.\n- Check that transient errors recover within three attempts.`;
  const linked = await driver.sessions.createWorktree({ branch, responses: [{ prompt: dashboardPrompt, reply: dashboardReply }] });
  await driver.chat.sendPrompt(dashboardPrompt);
  await driver.chat.shouldBeIdle();
  await expect(page.getByRole("heading", { name: "Verify the retry behavior" })).toBeVisible();
  await driver.sessions.shouldBeSelected(linked);
  await driver.preview.openSidebar();
  const dashboardTab = page.getByRole("tab", { name: dashboardName, exact: true });
  await dashboardTab.click();
  await expect(dashboardTab).toHaveAttribute("aria-selected", "true");
  const frame = page.frameLocator(`iframe[title="${dashboardName}"]`);
  await expect(frame.getByRole("heading", { name: "Ready for the next request", exact: true })).toBeVisible();
  await frame.getByRole("button", { name: "Run health check", exact: true }).click();
  await expect(frame.getByRole("status")).toHaveText("All checks passed. Session identity preserved.");
  await frame.locator("html").evaluate(async () => { await document.fonts.ready; });
  await screenshot("managed-app");
  await driver.preview.closeSidebar();
  await page.getByRole("textbox", { name: "Message Pi", exact: true }).focus();

  await driver.quickOpen.openCommands();
  await driver.quickOpen.typeCommand("switch server");
  await page.getByRole("option", { name: /Action: Switch server/ }).click();
  const servers = page.getByRole("dialog", { name: "Switch server", exact: true });
  for (const name of ["Linux build host", "Team dev server"]) await expect(servers.getByRole("button", { name, exact: true })).toBeVisible();
  await screenshot("saved-servers", servers);
  await page.keyboard.press("Escape");
  await expect(servers).toBeHidden();

  const docsPrompt = "Update the setup guide";
  await driver.sessions.create({ projectName: "docs-site", responses: [{ prompt: docsPrompt, reply: "The setup guide is ready for a second pass." }] });
  await driver.chat.sendPrompt(docsPrompt);
  await driver.chat.shouldBeIdle();
  await driver.inbox.parkCurrent();

  const home = page.getByRole("region", { name: "Session activity", exact: true });
  await expect(home.getByRole("heading", { name: "Let’s cook", exact: true })).toBeVisible();
  const ready = home.getByRole("region", { name: "Ready", exact: true });
  await expect(ready.getByRole("button", { name: `Open ${dashboardPrompt}`, exact: true })).toBeVisible();
  const later = home.getByRole("region", { name: "Later", exact: true });
  await later.getByRole("button", { expanded: false }).click();
  await expect(later.getByRole("button", { name: `Resume ${docsPrompt}`, exact: true })).toBeVisible();
  await screenshot("home");

  // Written last: a manifest means every image and its UI checks completed successfully.
  await writeFile(join(output, "manifest.json"), JSON.stringify({
    mockModel: true, realUI: true, viewport, workspaceViewport, changesViewport, deviceScaleFactor: 2, files,
  }, null, 2) + "\n");
  console.log(`Showcase written to ${output}`);
} finally {
  try { await app?.dispose(); }
  finally {
    try { await browser?.close(); }
    finally { await rm(agentDir, { recursive: true, force: true }); }
  }
}
