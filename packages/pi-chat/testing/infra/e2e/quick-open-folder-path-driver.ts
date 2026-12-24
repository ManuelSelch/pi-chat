import { expect, type Page } from "@playwright/test";
import type { TestWorld } from "../pi-chat/test-world.js";

export const worktreeActionNames = ["New worktree", "Move session to worktree", "Push branch", "Merge worktree", "Remove worktree", "New session", "New in main"] as const;

export class QuickOpenFolderPathDriver {
  private query = "";
  constructor(private readonly page: Page, private readonly world: TestWorld) {}

  private input() {
    // Home uses inline search; other views open a modal above it. Wait for the active search in either mode.
    return this.page.getByRole("textbox", { name: /^(Search folders, worktrees, sessions and actions|Search sessions and projects)$/ }).and(this.page.locator(":focus"));
  }

  async close(): Promise<void> {
    await this.page.keyboard.press("Escape");
    await expect(this.page.getByRole("listbox", { name: "Folders, worktrees, sessions and actions" })).not.toBeVisible();
  }

  async open(): Promise<void> {
    await this.page.keyboard.press("ControlOrMeta+o");
    await expect(this.input()).toBeFocused();
  }

  async openCommands(): Promise<void> {
    await this.page.keyboard.press("ControlOrMeta+k");
    await this.shouldHaveSearch("/");
  }

  async typeCommand(name: string): Promise<void> {
    await this.input().pressSequentially(name);
    await this.shouldHaveSearch(`/${name}`);
  }

  async completeCommand(): Promise<void> { await this.input().press("Tab"); }

  private session(title: string) {
    return this.page.getByRole("option").filter({ has: this.page.getByText(title, { exact: true }) });
  }
  async shouldShowWorktreeSession(repositoryName: string, branch: string): Promise<void> {
    const result = this.page.getByRole("option").filter({ has: this.page.getByText(branch, { exact: true }) });
    await expect(result).toHaveCount(1);
    await expect(result).toBeVisible();
    await expect(result).toHaveAttribute("aria-label", /^Session:/);
    await expect(result).toContainText(repositoryName);
    await expect(result).not.toContainText("New session");
  }
  async shouldFindWorktreeSessionByTitle(title: string, repositoryName: string, branch: string): Promise<void> {
    await this.input().fill(`@${title}`);
    await this.shouldShowWorktreeSession(repositoryName, branch);
  }
  async shouldShowSessionOnce(title: string): Promise<void> { await expect(this.session(title)).toHaveCount(1); }
  async shouldNotShowSession(title: string): Promise<void> { await expect(this.session(title)).toHaveCount(0); }
  async selectSession(title: string): Promise<void> {
    const release = this.world.reserveSession([]);
    try {
      await this.session(title).click();
      await expect(this.page.getByRole("textbox", { name: "Message Pi" })).toBeEnabled();
    } finally { release(); }
  }

  private async scopes(): Promise<{ folder: string; worktree: string }> {
    await this.page.getByRole("button", { name: "# Folders", exact: true }).click();
    const folder = this.page.getByRole("option").first();
    await expect(folder).toBeVisible();
    const folderName = await folder.getAttribute("aria-label");
    await this.page.getByRole("button", { name: "% Worktrees", exact: true }).click();
    const worktree = this.page.getByRole("option", { name: /Worktree: feature\/palette/ });
    await expect(worktree).toBeVisible();
    return { folder: folderName!, worktree: (await worktree.getAttribute("aria-label"))! };
  }

  async shouldHideFolderAndWorktreePaths(): Promise<void> {
    const { folder, worktree } = await this.scopes();
    expect(folder).not.toMatch(/New session ·/);
    expect(worktree).not.toContain("palette-checkout");
    expect(worktree).toContain("palette-repo");
  }

  async searchByFolderPath(): Promise<void> {
    await this.input().fill("%palette-checkout");
  }

  async shouldFindMatchingFolderWithoutShowingItsPath(): Promise<void> {
    const result = this.page.getByRole("option", { name: /Worktree: feature\/palette/ });
    await expect(result).toBeVisible();
    await expect(result).not.toContainText("palette-checkout");
    await expect(result).not.toHaveAttribute("aria-label", /palette-checkout/);
  }

  action(name: string) {
    return this.page.getByRole("option").filter({ has: this.page.getByText(name, { exact: true }) });
  }

  async search(query: string): Promise<void> {
    this.query = query;
    await this.input().fill(query);
    await expect(this.input()).toHaveValue(query);
  }

  async activateSelected(): Promise<void> {
    // Context refresh may briefly disable an exact action while another fuzzy result is selected.
    const matchingAction = worktreeActionNames.find(name => name.toLowerCase().includes(this.query.trim().toLowerCase()));
    if (this.query.trim() && matchingAction) {
      await expect(this.action(matchingAction)).toBeEnabled();
      await this.shouldHaveSelectedAction(matchingAction);
    }
    await expect(this.page.getByRole("option", { selected: true })).toHaveCount(1);
    await this.input().press("Enter");
  }

  async selectAction(name: string): Promise<void> {
    const target = this.action(name);
    await expect(target).toHaveCount(1);
    await expect(target).toBeEnabled();
    const count = await this.page.getByRole("option").count();
    for (let index = 0; index < count; index++) {
      if (await target.getAttribute("aria-selected") === "true") break;
      await this.input().press("ArrowDown");
    }
    await this.shouldHaveSelectedAction(name);
    await this.activateSelected();
  }

  async backFromAction(): Promise<void> {
    await this.page.getByRole("button", { name: /^(Back to quick switcher|Back to search)$/ }).click();
    await expect(this.input()).toBeFocused();
  }

  async shouldHaveSearch(query: string): Promise<void> {
    await expect(this.input()).toHaveValue(query);
  }

  async shouldHaveSelectedAction(name: string): Promise<void> {
    await expect(this.action(name)).toHaveAttribute("aria-selected", "true");
  }

  async shouldHaveSingleWorkspaceDialog(): Promise<void> {
    await expect(this.page.getByRole("dialog")).toHaveCount(1);
    await expect(this.page.getByRole("dialog")).toBeVisible();
  }

  async shouldShowWorktreeActionContext(context: { repository: string; branch: string }): Promise<void> {
    for (const name of worktreeActionNames) {
      const action = this.action(name);
      await expect(action).toHaveCount(1);
      await expect(action).toBeVisible();
      await expect(action.getByText(context.repository, { exact: true })).toBeVisible();
      await expect(action.getByText(context.branch, { exact: true })).toBeVisible();
    }
  }

  async shouldHaveNoWorktreeActions(): Promise<void> {
    for (const name of worktreeActionNames) await expect(this.action(name)).toHaveCount(0);
  }
}
