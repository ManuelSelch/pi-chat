import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { expect, type Locator, type Page } from "@playwright/test";
import { createSessionFromQuickSwitcher } from "./browser-session-actions.js";
import type { TestWorld } from "../pi-chat/test-world.js";

/** Assertions use the rendered panel; no catalogue or socket state is mocked. */
export class BrowserProjectsDriver {
  private readonly panel: Locator;
  private readonly baseline: { head: string; branch: string; status: string } | undefined;

  constructor(private readonly page: Page, private readonly world: TestWorld) {
    this.panel = page.getByRole("dialog", { name: "Sessions", exact: true }).or(page.getByRole("navigation", { name: "Sessions", exact: true }));
    this.baseline = this.captureBaseline();
  }

  private git(args: readonly string[]): string {
    return execFileSync("git", ["-C", this.world.projectPath, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  }
  /** Test infrastructure writes .pi-chat metadata; only user checkout changes count. */
  private status(): string {
    // Pi and test infrastructure write agent metadata into the checkout.
    return this.git(["status", "--porcelain"]).split("\n").filter(line => !/(\.pi-(chat|sessions)\/|auth\.json$|models-store\.json$|\.pi\/)/.test(line)).join("\n");
  }
  private captureBaseline(): { head: string; branch: string; status: string } | undefined {
    try { return { head: this.git(["rev-parse", "HEAD"]), branch: this.git(["rev-parse", "--abbrev-ref", "HEAD"]), status: this.status() }; }
    catch { return undefined; }
  }

  // Cross-package runtime-tool isolation assertion; feature-owned Git cases live in plugins/worktrees.
  async shouldKeepPrimaryCheckout(): Promise<void> {
    assert(this.baseline, "Primary checkout baseline needs a Git repository");
    expect(this.git(["rev-parse", "HEAD"])).toBe(this.baseline.head);
    expect(this.git(["rev-parse", "--abbrev-ref", "HEAD"])).toBe(this.baseline.branch);
    expect(this.status()).toBe(this.baseline.status);
  }

  async open(): Promise<void> {
    if (!await this.panel.isVisible()) await this.page.getByRole("button", { name: "Sessions", exact: true }).click();
    await expect(this.panel).toBeVisible();
  }

  async close(): Promise<void> {
    const drawer = this.page.getByRole("dialog", { name: "Sessions", exact: true });
    if (await drawer.isVisible()) await drawer.getByRole("button", { name: "Close sessions", exact: true }).click();
    else await this.page.getByRole("banner").getByRole("button", { name: "Sessions", exact: true }).click();
    await expect(this.panel).not.toBeVisible();
  }

  async toggleWithShortcut(): Promise<void> {
    await this.page.keyboard.press("ControlOrMeta+b");
  }

  async shouldBeClosed(): Promise<void> {
    await expect(this.panel).toHaveCount(0);
  }

  async shouldBeSidebar(): Promise<void> {
    await expect(this.page.getByRole("navigation", { name: "Sessions", exact: true })).toBeVisible();
    await expect(this.page.getByRole("dialog", { name: "Sessions", exact: true })).toHaveCount(0);
    await expect(this.page.locator("body")).not.toHaveAttribute("data-scroll-locked");
  }

  async shouldBeOpenBehindDialog(): Promise<void> {
    await expect(this.page.getByRole("navigation", { name: "Sessions", exact: true })).toBeVisible();
    await expect(this.page.getByRole("dialog", { name: "Sessions", exact: true })).toHaveCount(0);
    await expect(this.page.locator("body")).toHaveAttribute("data-scroll-locked");
  }

  async shouldBeDrawer(): Promise<void> {
    const drawer = this.page.getByRole("dialog", { name: "Sessions", exact: true });
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("aria-modal", "true");
    await expect(this.page.getByRole("navigation", { name: "Sessions", exact: true })).toHaveCount(0);
    await expect.poll(() => drawer.evaluate(node => node.contains(document.activeElement))).toBe(true);
  }

  async shouldKeepFocusInSidebar(): Promise<void> {
    await expect.poll(() => this.panel.evaluate(node => node.contains(document.activeElement))).toBe(true);
  }

  async shouldCenterWorkspace(page: "home" | "transcript"): Promise<void> {
    const content = page === "home" ? this.page.getByRole("heading", { name: "Lets cook" }) : this.page.getByRole("main").locator(".mantine-Container-root").first();
    const composer = this.page.locator("form").filter({ has: this.page.getByRole("textbox", { name: "Message Pi" }) });
    await expect.poll(async () => {
      const panel = await this.panel.boundingBox();
      const column = await content.boundingBox();
      const form = page === "transcript" ? await composer.boundingBox() : null;
      const viewport = this.page.viewportSize();
      if (!panel || !column || !viewport || (page === "transcript" && !form)) return false;
      const center = (panel.x + panel.width + viewport.width) / 2;
      return Math.abs(column.x + column.width / 2 - center) < 2 && (!form || Math.abs(form.x + form.width / 2 - center) < 2);
    }).toBe(true);
  }

  async shouldNotOverlapWorkspace(): Promise<void> {
    await expect.poll(async () => {
      const panel = await this.panel.boundingBox();
      const composer = await this.page.getByRole("textbox", { name: "Message Pi" }).boundingBox();
      const transcript = await this.page.getByRole("main").locator(".mantine-Container-root").first().boundingBox();
      const dockLocator = this.page.getByLabel("Extension panels", { exact: true });
      const dock = await dockLocator.count() ? await dockLocator.boundingBox() : null;
      if (!panel || !composer || !transcript) return false;
      return panel.x + panel.width <= composer.x && panel.x + panel.width <= transcript.x
        && (!dock || dock.x >= transcript.x + transcript.width);
    }).toBe(true);
  }

  async selectSession(title: string): Promise<void> {
    await this.panel.getByRole("button", { name: `Open ${title}`, exact: true }).click();
    await expect(this.panel).toBeVisible();
  }

  async createSession(): Promise<void> {
    const release = this.world.reserveSession([]);
    try {
      const drawer = this.page.getByRole("dialog", { name: "Sessions", exact: true });
      const phone = await drawer.isVisible();
      if (phone) await this.close();
      await createSessionFromQuickSwitcher(this.page);
      await expect(this.page.getByRole("textbox", { name: "Message Pi" })).toBeEnabled();
      await this.open();
    } finally { release(); }
  }

  async shouldAllowTranscriptScroll(): Promise<void> {
    const start = await this.page.evaluate(() => window.scrollY);
    const composer = await this.page.getByRole("textbox", { name: "Message Pi" }).boundingBox();
    expect(composer).not.toBeNull();
    await this.page.mouse.move(composer!.x + composer!.width / 2, 200);
    await this.page.mouse.wheel(0, start > 0 ? -400 : 400);
    await expect.poll(() => this.page.evaluate(() => window.scrollY)).not.toBe(start);
    await expect(this.panel).toBeVisible();
  }

  // Worktree quickswitcher/Push scenario scaffolds; never behavioral evidence.
  async givenLocalPushRemote(): Promise<void> {
    throw new Error("Scenario draft: givenLocalPushRemote awaits approval and test mechanics.");
  }

  async shouldHavePushedBranch(_branch: string): Promise<void> {
    throw new Error("Scenario draft: shouldHavePushedBranch awaits approval and test mechanics.");
  }
}
