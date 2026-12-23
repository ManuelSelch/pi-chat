import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium, expect, type Locator } from "@playwright/test";
import { assembleShowcaseHtml } from "./readme-showcase/assembly.js";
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
let preview: { url: string; dispose(): Promise<void> } | undefined;

try {
  const { PiChatBrowserDriver } = await import("../testing/infra/e2e/pi-chat-browser-driver.js");
  const { showcaseExtension, reviewPrompt, reviewReply, skill, startShowcasePreview } = await import("./readme-showcase/fixtures.js");
  browser = await chromium.launch({ headless: true });
  const viewport = { width: 1440, height: 1000 };
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, colorScheme: "dark", reducedMotion: "reduce", locale: "en-US", timezoneId: "UTC" });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(20_000);
  const driver = await PiChatBrowserDriver.start(page, { projectName: "pi-chat-demo", extensions: [showcaseExtension] });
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

  for (const note of [
    { prompt: "Keyboard shortcuts", reply: "## Keyboard shortcuts\n\n- **⌘O** opens the Quick Switcher\n- **⌘B** toggles the Sessions sidebar\n- **Escape** stops the current run" },
    { prompt: "Project navigation", reply: "## Keep your context\n\nUse the **Sessions** sidebar to resume a conversation. Park a session in **Later** when you want to return to it." },
  ]) {
    await driver.sessions.create({ responses: [note] });
    await driver.chat.sendPrompt(note.prompt);
    await expect(page.getByRole("heading", { name: note.reply.split("\n")[0].replace("## ", ""), exact: true })).toBeVisible();
    await driver.chat.shouldBeIdle();
  }
  await driver.sessions.create({ projectName: "retry-review", skills: [skill], responses: [{ prompt: reviewPrompt, reply: reviewReply, readSkill: skill.name }] });
  await driver.chat.sendPrompt(reviewPrompt);
  await driver.chat.shouldBeIdle();
  await expect(page.getByRole("heading", { name: "Keep retries in the same session" })).toBeVisible();
  await expect(page.getByTestId("tool-card")).toHaveCount(1);
  await expect(page.getByTestId("tool-card")).toHaveClass(/success/);
  await page.getByTestId("tool-group").locator(":scope > summary").click();
  await expect(page.getByTestId("tool-card")).toBeVisible();
  await expect(page.locator("pre code .hljs-keyword").first()).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
  await driver.projects.open();
  await driver.projects.shouldBeSidebar();
  await driver.theme.shouldFollowSystemAppearance("dark");
  await screenshot("workspace");
  await screenshot("projects", page.getByRole("navigation", { name: "Sessions", exact: true }));

  await driver.projects.close();
  await driver.files.followTranscriptLink("Review the source");
  await driver.files.shouldShowLineTarget("src/main.ts", 2);
  await driver.files.beginComment("Keep the session-bound client outside the retry loop.");
  await driver.files.shouldHaveDraft("Keep the session-bound client outside the retry loop.");
  await expect(page.getByRole("region", { name: "Source for src/main.ts", exact: true })).toContainText("shouldRetry");
  await screenshot("files");
  await driver.files.close();

  await driver.changes.open();
  await driver.changes.addLineComment("src/main.ts", "Preserve the session client and bound transient retries.");
  await expect(page.getByText("Preserve the session client and bound transient retries.", { exact: true })).toBeVisible();
  await screenshot("changes");
  await driver.changes.close();

  preview = await startShowcasePreview();
  await driver.preview.open();
  await driver.preview.editAddress(preview.url);
  await page.getByRole("textbox", { name: "Preview URL", exact: true }).press("Enter");
  const frame = page.frameLocator('iframe[aria-label="Session preview"]');
  await expect(frame.getByRole("heading", { name: "Ready for the next request", exact: true })).toBeVisible();
  await frame.getByRole("button", { name: "Run health check", exact: true }).click();
  await expect(frame.getByRole("status")).toHaveText("All checks passed. Session identity preserved.");
  await frame.locator("html").evaluate(async () => { await document.fonts.ready; });
  await screenshot("browser");
  await driver.preview.close();

  await driver.chat.sendPrompt("/showcase-question ");
  await expect(page.getByRole("dialog", { name: "Review the retry strategy", exact: true })).toBeVisible();
  await driver.prompts.choose("Review the retry strategy", "Reuse the session client");
  await driver.prompts.shouldHaveChoice("Review the retry strategy", "Reuse the session client");
  await screenshot("native-prompt");
  await driver.prompts.minimize("Review the retry strategy");
  await driver.prompts.reopen("Review the retry strategy");
  await driver.prompts.shouldHaveChoice("Review the retry strategy", "Reuse the session client");
  await driver.prompts.minimize("Review the retry strategy");
  await driver.prompts.stop();
  await driver.waitUntilReady();

  await page.setViewportSize({ width: 620, height: 820 });
  await driver.quickOpen.open();
  const switcher = page.getByRole("dialog");
  await switcher.getByRole("button", { name: "@ Sessions", exact: true }).click();
  const options = switcher.getByRole("option");
  await expect(options).toHaveCount(3);
  await driver.quickOpen.shouldShowSessionOnce("Review retry behavior");
  for (const option of await options.all()) await expect(option).toBeInViewport({ ratio: 1 });
  await screenshot("quick-switcher", switcher);
  await driver.quickOpen.close();
  await page.setViewportSize(viewport);
  await driver.projects.open();
  await driver.theme.setSystemAppearance("light");
  await driver.theme.shouldFollowSystemAppearance("light");
  await expect(page.getByRole("heading", { name: "Keep retries in the same session" })).toBeVisible();
  await screenshot("light");

  const embedded = async (name: string) => (await readFile(join(output, `${name}.png`))).toString("base64");
  const html = assembleShowcaseHtml({ workspace: await embedded("workspace"), projects: await embedded("projects"), switcher: await embedded("quick-switcher"), light: await embedded("light") });
  const assembly = await context.newPage();
  assembly.on("pageerror", error => errors.push(error.message));
  await assembly.setContent(html, { waitUntil: "load" });
  await assembly.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(image => image.decode()));
  });
  await expect(assembly.locator(".switcher img")).toHaveCSS("object-fit", "contain");
  await assembly.locator(".showcase").screenshot({ path: join(output, "pi-chat-showcase.png"), animations: "disabled" });
  files.push("pi-chat-showcase.png");
  if (errors.length) throw new Error(`Browser errors: ${errors.join("; ")}`);
  await writeFile(join(output, "preview.html"), html);
  // Written last: a manifest means every image and its UI checks completed successfully.
  await writeFile(join(output, "manifest.json"), JSON.stringify({
    layout: "Product first", mockModel: true, realUI: true, viewport, deviceScaleFactor: 2,
    files: [...files, "preview.html"],
  }, null, 2) + "\n");
  console.log(`Showcase written to ${output}`);
} finally {
  try { await app?.dispose(); }
  finally {
    try { await browser?.close(); }
    finally {
      try { await preview?.dispose(); }
      finally { await rm(agentDir, { recursive: true, force: true }); }
    }
  }
}
