import assert from "node:assert/strict";
import { createSessionFromQuickSwitcher } from "./browser-session-actions.js";
import { expect, type Locator, type Page } from "@playwright/test";
import type { AssistantResponse, TestSessionResources, TestWorld } from "../pi-chat/test-world.js";

const handleBrand = Symbol("PiChatBrowserSession");
export interface BrowserSessionHandle { readonly [handleBrand]: true }
export interface CreateBrowserSessionOptions extends TestSessionResources {
  responses: readonly AssistantResponse[];
}
export interface WorktreeSessionTarget { branch: string; base?: string }
export interface CreateWorktreeSessionOptions extends CreateBrowserSessionOptions { branch: string; base: string }

/** Session identity comes from rendered sidebar rows, never from their order. */
export class BrowserSessionsDriver {
  private readonly ids = new WeakMap<BrowserSessionHandle, string>();

  constructor(private readonly page: Page, private readonly world: TestWorld) {}

  // Scenario-review scaffolds. These must fail explicitly until mechanics are approved.
  async shouldHaveWorktreeControls(visible: boolean): Promise<void> { throw new Error("Scaffolded: assert exactly one contributed create action and Move menu when enabled, or no plugin-contributed UI/commands/overlays when disabled (native commands excluded); do not repair focus or navigate"); }
  async openWorktreeCreation(): Promise<void> { throw new Error("Scaffolded: open the header worktree creation popover"); }
  async openWorktreeMove(): Promise<void> { throw new Error("Scaffolded: open Move from the current session's branch menu"); }
  async shouldOfferWorktreeBase(base: string): Promise<void> { throw new Error("Scaffolded: assert the selected base in the worktree form"); }
  async createWorktree(options: CreateWorktreeSessionOptions): Promise<BrowserSessionHandle> { throw new Error("Scaffolded: submit creation, reserve response resources, and capture the new session handle"); }
  async moveToWorktree(session: BrowserSessionHandle, target: WorktreeSessionTarget): Promise<void> { throw new Error("Scaffolded: submit Move and remap this conversation's handle only after confirmed replacement"); }
  async submitRejectedWorktreeMove(session: BrowserSessionHandle, target: WorktreeSessionTarget): Promise<void> { throw new Error("Scaffolded: submit Move and wait for an authoritative failure without remapping the handle"); }
  async shouldRetainMovedTitle(session: BrowserSessionHandle): Promise<void> { throw new Error("Scaffolded: compare the moved title with the title captured before Move"); }
  async shouldKeepArchivedSource(session: BrowserSessionHandle): Promise<void> { throw new Error("Scaffolded: assert the original history still exists, is archived, and differs from the active continuation"); }
  async shouldKeepUnarchivedSource(session: BrowserSessionHandle): Promise<void> { throw new Error("Scaffolded: assert the original runtime/history remains current and unarchived"); }
  async shouldRunToolsInWorktree(session: BrowserSessionHandle, branch: string): Promise<void> { throw new Error("Scaffolded: exercise real runtime tools against worktree-only probe files, not just projected labels"); }
  async shouldBlockWorktreeMove(): Promise<void> { throw new Error("Scaffolded: assert the busy warning and disabled Move submission without stopping the turn"); }
  async shouldShowWorktreeFailure(reason: "branch-in-use" | "session-initialization"): Promise<void> { throw new Error("Scaffolded: assert the user-visible worktree failure for this operation"); }
  async failNextWorktreeSessionOpen(): Promise<void> { throw new Error("Scaffolded: inject one target runtime-initialization failure at the existing isolated TestWorld factory boundary"); }
  async retryWorktreeMove(session: BrowserSessionHandle): Promise<void> { throw new Error("Scaffolded: retry entry into the already-created checkout without replaying Git creation"); }

  private panel(): Locator {
    return this.page.getByRole("navigation", { name: "Sessions", exact: true }).or(this.page.getByRole("dialog", { name: "Sessions", exact: true }));
  }
  private rows(): Locator { return this.panel().locator("[data-session-id]"); }
  private row(handle: BrowserSessionHandle): Locator {
    const id = this.ids.get(handle);
    assert(id, "Session belongs to another application or is not a valid handle");
    return this.panel().locator(`[data-session-id="${id}"]`);
  }
  private async openNavigation(): Promise<void> {
    if (!await this.panel().isVisible()) await this.page.getByRole("button", { name: "Sessions", exact: true }).click();
    await expect(this.panel()).toBeVisible();
  }
  private async closePhoneNavigation(): Promise<void> {
    const drawer = this.page.getByRole("dialog", { name: "Sessions", exact: true });
    if (await drawer.isVisible()) {
      await drawer.getByRole("button", { name: "Close sessions", exact: true }).click();
      await expect(drawer).toHaveCount(0);
    }
  }

  async create(options: CreateBrowserSessionOptions): Promise<BrowserSessionHandle> {
    await this.closePhoneNavigation();
    const release = this.world.reserveSession(options.responses, options);
    try {
      const homeSearch = this.page.getByRole("main").getByRole("textbox", { name: "Search sessions and projects" });
      if (await homeSearch.isVisible()) await homeSearch.press("Enter");
      else await createSessionFromQuickSwitcher(this.page);
      const composer = this.page.getByRole("textbox", { name: "Message Pi" });
      await expect(composer).toBeVisible();
      await expect(composer).toBeEnabled();
      await expect(composer).not.toHaveAttribute("aria-busy", "true");
      await expect(this.page.getByText("Opening…", { exact: true })).not.toBeVisible();
      await expect(this.page.getByText("Connecting…", { exact: true })).not.toBeVisible();
      await this.openNavigation();
      const selected = this.rows().filter({ has: this.page.locator('button[aria-current="true"]') });
      await expect(selected).toHaveCount(1);
      const id = await selected.getAttribute("data-session-id");
      assert(id, "New session must have a runtime identity");
      const handle = Object.freeze({ [handleBrand]: true as const });
      this.ids.set(handle, id);
      await this.closePhoneNavigation();
      return handle;
    } finally { release(); }
  }

  async switchTo(handle: BrowserSessionHandle): Promise<void> {
    await this.openNavigation();
    const id = this.ids.get(handle);
    assert(id, "Unknown session handle");
    await this.panel().locator(`[data-session-id="${id}"]`).getByRole("button", { name: /^Open / }).click();
    await this.shouldBeSelected(handle);
    await this.closePhoneNavigation();
  }
  async changeLiveTitleWhileCatalogueIsStale(title: string): Promise<void> {
    this.world.pauseCatalogueScans();
    this.world.sessionTitle.setTitle(title);
    await expect.poll(() => this.world.catalogueScanBlocked).toBe(true);
    await expect(this.page.getByRole("banner").getByText(title, { exact: true })).toBeVisible();
  }
  async shouldBeSelected(handle: BrowserSessionHandle): Promise<void> {
    await this.openNavigation();
    await expect(this.row(handle).getByRole("button", { name: /^Open / })).toHaveAttribute("aria-current", "true");
    await this.closePhoneNavigation();
  }
  async shouldHaveCount(count: number): Promise<void> {
    await this.openNavigation();
    await expect(this.rows()).toHaveCount(count);
    await this.closePhoneNavigation();
  }
  async close(handle: BrowserSessionHandle): Promise<void> {
    await this.switchTo(handle);
    await this.page.getByRole("button", { name: "Close current session view", exact: true }).click();
    await expect(this.page.getByRole("textbox", { name: "Search sessions and projects" })).toBeVisible();
  }
}
