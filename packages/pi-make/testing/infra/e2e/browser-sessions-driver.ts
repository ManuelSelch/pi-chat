import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { QuickOpenFolderPathDriver, worktreeActionNames } from "./quick-open-folder-path-driver.js";
import { createSessionFromQuickSwitcher } from "./browser-session-actions.js";
import { expect, type Locator, type Page } from "@playwright/test";
import type { AssistantResponse, TestSessionResources, TestWorld } from "../pi-chat/test-world.js";

const handleBrand = Symbol("PiChatBrowserSession");
export interface BrowserSessionHandle { readonly [handleBrand]: true }
export interface CreateBrowserSessionOptions extends TestSessionResources {
  responses: readonly AssistantResponse[];
}
export interface WorktreeSessionTarget { branch: string }
export interface CreateWorktreeSessionOptions extends CreateBrowserSessionOptions { branch: string }

/** Session identity comes from rendered sidebar rows, never from their order. */
export class BrowserSessionsDriver {
  private readonly ids = new WeakMap<BrowserSessionHandle, string>();
  private readonly titles = new WeakMap<BrowserSessionHandle, string>();
  private readonly savedPaths = new Map<string, string>();
  private pendingMoveTitle?: string;
  private selectedSessionId?: string;

  constructor(private readonly page: Page, private readonly world: TestWorld) {}

  /** One branch control and one set of commands while enabled; none when disabled. */
  async shouldHaveWorktreeControls(visible: boolean): Promise<void> {
    await expect(this.page.getByRole("button", { name: "Worktree actions", exact: true })).toHaveCount(visible ? 1 : 0);
    await expect(this.page.getByRole("button", { name: "New worktree session", exact: true })).toHaveCount(0);
    await expect(this.page.getByRole("button", { name: "Worktree menu", exact: true })).toHaveCount(0);
    const quickOpen = new QuickOpenFolderPathDriver(this.page, this.world);
    if (visible) await this.openWorktreeActions();
    else { await quickOpen.open(); await quickOpen.search("/ worktree"); }
    if (visible) {
      await expect(this.page.getByRole("option")).toHaveCount(worktreeActionNames.length);
      for (const name of worktreeActionNames) await expect(quickOpen.action(name)).toHaveCount(1);
    } else await quickOpen.shouldHaveNoWorktreeActions();
    await quickOpen.close();
  }

  /** Merge/Remove are available only inside a linked worktree, never the primary checkout. */
  async shouldHaveWorktreeLifecycleEnabled(enabled: boolean): Promise<void> {
    await this.openWorktreeActions();
    const quickOpen = new QuickOpenFolderPathDriver(this.page, this.world);
    for (const name of ["Merge worktree", "Remove worktree"]) {
      const item = quickOpen.action(name);
      await expect(item).toHaveCount(1);
      if (enabled) await expect(item).toBeEnabled();
      else await expect(item).toBeDisabled();
    }
    await this.page.keyboard.press("Escape");
  }

  async openWorktreeCreation(): Promise<void> {
    await this.openWorktreeActions();
    await new QuickOpenFolderPathDriver(this.page, this.world).selectAction("New worktree");
    await this.shouldShowWorktreeForm("create");
  }

  async openHomeWorktreeCreation(): Promise<void> {
    await this.page.getByRole("region", { name: "Session activity", exact: true })
      .getByRole("button", { name: "New worktree", exact: true }).click();
    await this.shouldShowWorktreeForm("create");
  }

  async backFromWorktreeCreation(): Promise<void> {
    await this.page.getByRole("dialog", { name: "New worktree", exact: true }).getByRole("button", { name: "Back to Quick Switcher" }).click();
  }

  async openWorktreeMove(): Promise<void> {
    // Capture the live title before the popover owns focus or the phone drawer opens.
    await this.openNavigation();
    const selected = this.rows().filter({ has: this.page.locator('button[aria-current="true"]') });
    await expect(selected).toHaveCount(1);
    this.pendingMoveTitle = await this.titleOf(await selected.getAttribute("data-session-id") ?? "");
    await this.closePhoneNavigation();
    await this.openWorktreeActions();
    await new QuickOpenFolderPathDriver(this.page, this.world).selectAction("Move session to worktree");
    await this.shouldShowWorktreeForm("move");
  }

  async createWorktree(options: CreateWorktreeSessionOptions): Promise<BrowserSessionHandle> {
    const release = this.world.reserveSession(options.responses, options);
    try {
      const before = this.selectedSessionId;
      const dialog = this.page.getByRole("dialog", { name: "New worktree", exact: true });
      const branch = dialog.getByRole("textbox", { name: "Branch name" });
      await branch.fill(options.branch);
      await expect(dialog.getByRole("button", { name: "Create & open" })).toBeEnabled();
      await branch.press("Enter");
      await expect(dialog).not.toBeVisible();
      const id = await this.waitForSelectionChange(before);
      const handle = Object.freeze({ [handleBrand]: true as const });
      this.ids.set(handle, id);
      this.selectedSessionId = id;
      return handle;
    } finally { release(); }
  }

  async moveToWorktree(session: BrowserSessionHandle, target: WorktreeSessionTarget): Promise<void> {
    const before = this.ids.get(session);
    assert(before, "Unknown session handle");
    if (this.pendingMoveTitle !== undefined) this.titles.set(session, this.pendingMoveTitle);
    await this.submitWorktreeBranch("/worktree-move ", target.branch);
    this.ids.set(session, await this.waitForSelectionChange(before));
  }

  private async submitWorktreeBranch(prefix: string, branch: string): Promise<void> {
    const input = this.worktreeInput();
    await expect(input).toHaveValue(prefix);
    // Quick switcher places the caret after the prefix on the next frame.
    // Append only the argument so it can't race a full-field replacement.
    await input.press("End");
    await this.page.keyboard.insertText(branch);
    await expect(input).toHaveValue(prefix + branch);
    await input.press("Enter");
    await expect(this.page.getByRole("dialog", { name: "Quick switcher" })).not.toBeVisible();
  }

  async shouldRetainMovedTitle(session: BrowserSessionHandle): Promise<void> {
    const id = this.ids.get(session);
    const expected = this.titles.get(session);
    assert(id && expected, "Move must capture the source title first");
    await this.openNavigation();
    await expect.poll(() => this.titleOf(id)).toBe(expected);
    await this.closePhoneNavigation();
  }

  /** A worktree-only probe read through real bash proves the runtime cwd moved. */
  async shouldRunToolsInWorktree(_session: BrowserSessionHandle, branch: string): Promise<void> {
    const probe = `worktree-probe-${branch.replaceAll("/", "-")}.txt`;
    writeFileSync(join(this.worktreePath(branch), probe), "worktree-context-probe\n");
    const composer = this.page.getByRole("textbox", { name: "Message Pi" });
    await composer.fill(`!cat ${probe}`);
    await composer.press("Enter");
    await expect(this.page.getByRole("main").getByText("worktree-context-probe", { exact: false })).toHaveCount(1);
  }

  private worktreeInput(): Locator {
    return this.page.getByRole("dialog", { name: "Quick switcher" }).getByRole("textbox", { name: "Search folders, worktrees, sessions and actions" });
  }
  private worktreePath(branch: string): string {
    const repository = this.world.projectPath;
    return join(dirname(repository), `${basename(repository)}-worktrees`, branch.replaceAll("/", "-"));
  }
  private async waitForSelectionChange(before: string | undefined): Promise<string> {
    await this.openNavigation();
    const selected = this.rows().filter({ has: this.page.locator('button[aria-current="true"]') });
    await expect.poll(async () => await selected.getAttribute("data-session-id") ?? "").not.toBe(before ?? "");
    const id = await selected.getAttribute("data-session-id");
    assert(id, "The continuation must have a runtime identity");
    this.selectedSessionId = id;
    await this.closePhoneNavigation();
    return id;
  }
  private async titleOf(id: string): Promise<string> {
    const label = await this.panel().locator(`[data-session-id="${id}"]`).getByRole("button", { name: /^Open / }).getAttribute("aria-label");
    return (label ?? "").replace(/^Open /, "");
  }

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

  async closeNavigation(): Promise<void> { await this.closePhoneNavigation(); }

  async create(options: CreateBrowserSessionOptions): Promise<BrowserSessionHandle> {
    await this.closePhoneNavigation();
    const release = this.world.reserveSession(options.responses, options);
    try {
      await createSessionFromQuickSwitcher(this.page);
      const composer = this.page.getByRole("textbox", { name: "Message Pi" });
      // Session creation may be slow; allow the full test timeout.
      await expect(composer).toBeVisible({ timeout: 15_000 });
      await expect(composer).toBeEnabled({ timeout: 15_000 });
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
      this.selectedSessionId = id;
      this.titles.set(handle, await this.titleOf(id));
      await this.closePhoneNavigation();
      return handle;
    } finally { release(); }
  }

  /** Create through the ordinary folder picker, with a real isolated Git repository. */
  async createInIndependentRepository(options: CreateBrowserSessionOptions & { repositoryName: string }): Promise<BrowserSessionHandle> {
    const path = this.world.createIndependentRepository(options.repositoryName);
    await this.closePhoneNavigation();
    const before = this.selectedSessionId;
    const release = this.world.reserveSession(options.responses, options);
    try {
      await this.page.locator("body").press("Meta+o");
      await this.page.getByRole("button", { name: "/ Actions", exact: true }).click();
      await this.page.getByRole("option", { name: /Action: Open folder/ }).click();
      const picker = this.page.getByRole("dialog", { name: "Open server folder", exact: true });
      await picker.getByRole("textbox", { name: "Server folder path", exact: true }).fill(path);
      await picker.getByRole("button", { name: "Go to path", exact: true }).click();
      await expect(picker.getByRole("button", { name: "Open", exact: true })).toBeEnabled();
      await picker.getByRole("button", { name: "Open", exact: true }).click();
      await expect(picker).not.toBeVisible();
      const id = await this.waitForSelectionChange(before);
      const handle = Object.freeze({ [handleBrand]: true as const });
      this.ids.set(handle, id);
      return handle;
    } finally { release(); }
  }

  /** Capture persisted paths from rendered rows before a backend replaces its public runtime IDs. */
  async rememberSavedSessions(): Promise<void> {
    await this.openNavigation();
    const rows = await this.rows().evaluateAll(elements => elements.map(element => ({ id: element.getAttribute("data-session-id"), path: element.getAttribute("data-session-path") })));
    for (const { id, path } of rows) if (id && path) this.savedPaths.set(id, path);
    await this.closePhoneNavigation();
  }

  async releaseResponse(session: BrowserSessionHandle): Promise<void> {
    const path = this.savedPaths.get(this.ids.get(session) ?? "");
    assert(path, "Remember the saved session before releasing its response");
    await expect.poll(() => this.world.releaseControlledResponse(path)).toBe(true);
  }

  /** Resume the saved path via navigation, then replace the obsolete runtime identity. */
  async resumeSaved(session: BrowserSessionHandle): Promise<void> {
    const previous = this.ids.get(session);
    assert(previous, "Unknown session handle");
    const path = this.savedPaths.get(previous);
    assert(path, "Capture the saved conversation path before restarting the backend");
    const release = this.world.reserveSession([]);
    try {
      await this.openNavigation();
      const later = this.panel().getByRole("button", { name: /^Later/ });
      if (await later.count() && await later.getAttribute("aria-expanded") !== "true") await later.click();
      // Saved sessions may be Ready or Later; match the persisted path, not their old runtime ID/title.
      const target = this.panel().locator(`[data-session-path=${JSON.stringify(path)}]`);
      await target.getByRole("button", { name: /^(Open|Resume) / }).click();
      await expect(this.page.getByRole("textbox", { name: "Message Pi" })).toBeEnabled();
      await this.openNavigation();
      await expect(target.getByRole("button", { name: /^Open / })).toHaveAttribute("aria-current", "true");
      const id = await this.waitForSelectionChange(undefined);
      this.ids.set(session, id);
      await this.shouldBeSelected(session);
    } finally { release(); }
  }

  async switchTo(handle: BrowserSessionHandle): Promise<void> {
    await this.openNavigation();
    const id = this.ids.get(handle);
    assert(id, "Unknown session handle");
    await this.panel().locator(`[data-session-id="${id}"]`).getByRole("button", { name: /^Open / }).click();
    await this.shouldBeSelected(handle);
    this.selectedSessionId = id;
    await this.closePhoneNavigation();
  }
  async changeLiveTitleWhileCatalogueIsStale(title: string): Promise<void> {
    this.world.pauseCatalogueScans();
    this.world.sessionTitle.setTitle(title);
    await expect.poll(() => this.world.catalogueScanBlocked).toBe(true);
    // The header context belongs to the Worktrees plugin; the live title is
    // proven through the session navigation row while the catalogue is stale.
    await this.openNavigation();
    await expect(this.panel().getByRole("button", { name: `Open ${title}`, exact: true })).toBeVisible();
    await this.closePhoneNavigation();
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
    await expect(this.page.getByRole("region", { name: "Session activity", exact: true })).toBeVisible();
  }

  async shouldShowWorktreeForm(mode: "create" | "move"): Promise<void> {
    if (mode === "create") {
      const dialog = this.page.getByRole("dialog", { name: "New worktree", exact: true });
      await expect(dialog.getByRole("button", { name: "Choose repository" })).toBeVisible();
      await expect(dialog.getByRole("textbox", { name: "Branch name" })).toBeFocused();
      return;
    }
    const dialog = this.page.getByRole("dialog", { name: "Quick switcher" });
    await expect(dialog.getByRole("group", { name: "Move session to worktree", exact: true })).toBeVisible();
    await expect(this.worktreeInput()).toHaveValue("/worktree-move ");
    await expect(this.worktreeInput()).toBeFocused();
    await expect(dialog.getByText("<branch>", { exact: true })).toBeVisible();
  }

  async openWorktreeActions(): Promise<void> {
    await this.page.getByRole("button", { name: "Worktree actions", exact: true }).click();
    await new QuickOpenFolderPathDriver(this.page, this.world).shouldHaveSearch("/ worktree");
  }

  async shouldHaveUnifiedWorktreeControl(): Promise<void> {
    await expect(this.page.getByRole("button", { name: "Worktree actions", exact: true })).toHaveCount(1);
    await expect(this.page.getByRole("button", { name: "New worktree session", exact: true })).toHaveCount(0);
    await expect(this.page.getByRole("button", { name: "Worktree menu", exact: true })).toHaveCount(0);
  }

  async shouldOfferPushUpstream(upstream: string): Promise<void> {
    const dialog = this.page.getByRole("dialog", { name: "Push branch", exact: true });
    await expect(dialog).toBeVisible();
    const remote = dialog.getByRole("combobox", { name: "Remote", exact: true });
    await expect(remote).toBeVisible();
    await remote.click();
    await dialog.getByRole("option", { name: upstream.split("/")[0], exact: true }).click();
    await expect(dialog).toContainText(`First push sets ${upstream} as upstream.`);
    await expect(dialog.getByRole("button", { name: "Push & set upstream", exact: true })).toBeEnabled();
  }

  async confirmBranchPush(): Promise<void> {
    await this.page.getByRole("dialog", { name: "Push branch", exact: true }).getByRole("button", { name: "Push & set upstream", exact: true }).click();
  }

  async shouldShowBranchPushSuccess(upstream: string): Promise<void> {
    await expect(this.page.getByRole("dialog", { name: "Push branch", exact: true }).getByRole("status")).toHaveText(`Up to date with ${upstream}.`);
  }
}
