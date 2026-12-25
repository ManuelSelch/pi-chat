import { expect, type Locator, type Page, type WebSocket } from "@playwright/test";
import { launchPanelPlugin } from "./browser-panel-driver.js";
import type { KaneoHttpFixture } from "../pi-chat/fixtures/kaneo-http-fixture.js";

export type KaneoProject = "Pi Chat" | "StudioPilot";
export type KaneoGroup = "Todo" | "In progress" | "In review" | "Backlog" | "Done";

/** Kaneo assertions use the shared shell and real host RPC; only upstream HTTP is fake. */
export class BrowserKaneoDriver {
  private readonly traffic: string[] = [];
  private readonly pendingTasks = new Set<string>();
  private readonly sockets = new Set<WebSocket>();
  private readonly responseBodies = new Set<Promise<void>>();
  private observing = false;
  constructor(private readonly page: Page, private readonly fixture: KaneoHttpFixture, private readonly prepare: () => Promise<void>) {}

  private observeTraffic(): void {
    if (this.observing) return;
    this.observing = true;
    const page = this.page;
    page.on("request", request => this.traffic.push(`${request.method()} ${request.url()} ${JSON.stringify(request.headers())} ${request.postData() ?? ""}`));
    page.on("response", response => {
      const body = response.body().then(body => { this.traffic.push(body.toString()); }, () => undefined);
      this.responseBodies.add(body);
      void body.finally(() => this.responseBodies.delete(body));
    });
    page.on("websocket", socket => {
      this.sockets.add(socket);
      this.traffic.push(socket.url());
      socket.on("framesent", ({ payload }) => {
        const text = payload.toString(); this.traffic.push(text);
        const frame = JSON.parse(text);
        if (frame.method === "plugin.call" && frame.params?.contractId === "kaneo" && frame.params?.method === "tasks") this.pendingTasks.add(String(frame.requestId));
      });
      socket.on("framereceived", ({ payload }) => {
        const text = payload.toString(); this.traffic.push(text);
        const frame = JSON.parse(text);
        if (frame.requestId !== undefined) this.pendingTasks.delete(String(frame.requestId));
      });
      socket.on("close", () => this.sockets.delete(socket));
    });
  }
  private panel(): Locator { return this.page.getByRole("complementary", { name: "Side panel", exact: true }); }
  private tasks(): Locator { return this.panel().getByRole("region", { name: "Tasks", exact: true }); }
  private rows(): Locator { return this.tasks().getByRole("button", { name: /^(?:PIC|STU)-\d+ / }).filter({ visible: true }); }
  private dialog(): Locator { return this.page.getByRole("dialog", { name: "Repository project", exact: true }); }
  private async settings(): Promise<void> { await this.panel().getByRole("button", { name: "Repository mapping settings", exact: true }).click(); await expect(this.dialog()).toBeVisible(); }
  private async choose(label: string, value: string): Promise<void> {
    await this.dialog().getByRole("combobox", { name: label, exact: true }).click();
    await this.page.getByRole("option", { name: value, exact: true }).click();
  }
  async prepareService(): Promise<void> {
    this.observeTraffic();
    await this.prepare();
  }
  async open(): Promise<void> {
    const toggle = this.page.getByRole("button", { name: "Toggle side panel", exact: true });
    if (await toggle.isVisible() && await toggle.getAttribute("aria-expanded") === "false") await toggle.click();
    await launchPanelPlugin(this.page, "Tasks");
    await expect(this.tasks()).toBeVisible();
  }
  async saveProject(project: KaneoProject): Promise<void> {
    await this.settings();
    await this.choose("Workspace", "Personal");
    await this.choose("Kaneo project", project);
    await this.dialog().getByRole("button", { name: "Save", exact: true }).click();
    await expect(this.dialog()).not.toBeVisible();
  }
  async shouldNeedProject(): Promise<void> { await expect(this.tasks().getByText("Connect this repository", { exact: true })).toBeVisible(); }
  async shouldHaveProject(project: KaneoProject): Promise<void> {
    await this.settings();
    await expect(this.dialog().getByRole("combobox", { name: "Workspace", exact: true })).toHaveValue("Personal");
    await expect(this.dialog().getByRole("combobox", { name: "Kaneo project", exact: true })).toHaveValue(project);
    await this.dialog().getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(this.dialog()).not.toBeVisible();
  }
  async shouldShowTasks(ids: readonly string[]): Promise<void> {
    for (const id of ids) await expect(this.rows().filter({ hasText: id })).toBeVisible();
  }
  async shouldShowOnlyTasks(ids: readonly string[]): Promise<void> {
    await expect.poll(async () => (await this.rows().allTextContents()).map(text => text.match(/(?:PIC|STU)-\d+/)?.[0] ?? text).sort()).toEqual([...ids].sort());
  }
  async shouldHaveCompactRows(): Promise<void> {
    const heading = this.tasks().getByRole("button", { name: "Todo (2)", exact: true });
    await expect(heading).toHaveCSS("padding-top", "8px");
    await expect(heading).toHaveCSS("padding-left", "12px");
    await expect(heading).toHaveCSS("font-size", "12px");
    const row = this.rows().first();
    await expect(row).toHaveCSS("padding-top", "8px");
    await expect(row).toHaveCSS("padding-left", "32px");
    await row.hover();
    await expect(row).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    const tabs = this.panel().getByRole("tablist", { name: "Panel views", exact: true });
    const controls = this.panel().getByRole("group", { name: "Tasks toolbar", exact: true });
    const tabsBounds = await tabs.boundingBox();
    const controlsBounds = await controls.boundingBox();
    expect(tabsBounds).not.toBeNull();
    expect(controlsBounds).not.toBeNull();
    expect(tabsBounds!.x + tabsBounds!.width).toBeLessThanOrEqual(controlsBounds!.x);
    await expect(tabs).toHaveCSS("overflow-x", "auto");
  }
  async shouldHaveGroup(group: KaneoGroup, count: number, expanded: boolean): Promise<void> {
    const button = this.tasks().getByRole("button", { name: `${group} (${count})`, exact: true });
    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute("aria-expanded", String(expanded));
  }
  async toggleGroup(group: KaneoGroup): Promise<void> { await this.tasks().getByRole("button", { name: new RegExp(`^${group} \\(\\d+\\)$`) }).click(); }
  async search(query: string): Promise<void> { await this.tasks().getByRole("textbox", { name: "Search tasks", exact: true }).fill(query); }
  async shouldShowSearchResults(ids: readonly string[]): Promise<void> { await this.shouldShowOnlyTasks(ids); }
  async selectTask(id: string): Promise<void> { await this.rows().filter({ hasText: id }).click(); }
  async startWork(suggestedBranch: string): Promise<void> {
    await this.tasks().getByRole("button", { name: "Start work", exact: true }).click();
    const dialog = this.page.getByRole("dialog", { name: "New worktree", exact: true });
    await expect(dialog.getByRole("textbox", { name: "Branch name" })).toHaveValue(suggestedBranch);
    await expect(dialog.getByRole("button", { name: "Choose repository" })).toHaveCount(0);
  }
  async openLinkedWorktree(): Promise<void> {
    await this.tasks().getByRole("button", { name: "Open worktree", exact: true }).click();
  }
  async shouldShowDetails(details: { title: string; status: KaneoGroup; assignee: string; description: string; criteria: readonly string[] }): Promise<void> {
    await expect(this.tasks().getByRole("heading", { name: details.title, exact: true })).toBeVisible();
    for (const text of [details.status, `Assignee: ${details.assignee}`, details.description, ...details.criteria]) await expect(this.tasks().getByText(text, { exact: true }).filter({ visible: true })).toBeVisible();
  }
  async advance(id: string, destination: KaneoGroup): Promise<void> {
    await this.tasks().getByRole("button", { name: `Move ${id} to ${destination}`, exact: true }).click();
  }
  async prepareSubtasks(): Promise<void> { this.fixture.enableSubtasks(); }
  async shouldShowSubtask(child: string, parent: string, group: KaneoGroup): Promise<void> {
    const section = this.tasks().getByRole("region", { name: group, exact: true });
    const children = section.getByRole("list", { name: `Subtasks of ${parent}`, exact: true });
    await expect(children.getByRole("button", { name: new RegExp(`^${child} `) })).toBeVisible();
    await expect(section.getByRole("button", { name: new RegExp(`^${parent} .*, parent task,`) })).toBeVisible();
    await expect(section.getByRole("button", { name: new RegExp(`^Move ${parent} to `) })).toHaveCount(0);
  }
  async shouldNotShowTaskIn(id: string, group: KaneoGroup): Promise<void> {
    await expect(this.tasks().getByRole("region", { name: group, exact: true }).getByRole("button", { name: new RegExp(`^${id} `) })).toHaveCount(0);
  }
  async shouldLayOutTaskLabel(id: string, layout: "inline" | "stacked"): Promise<void> {
    const row = this.rows().filter({ hasText: id });
    await expect.poll(() => row.evaluate(button => {
      const [ticket, title] = Array.from(button.children, child => child.getBoundingClientRect());
      return title!.left >= ticket!.right && title!.top < ticket!.bottom ? "inline" : "stacked";
    })).toBe(layout);
  }
  async shouldShowTaskIn(id: string, group: KaneoGroup): Promise<void> {
    await expect(this.tasks().getByRole("region", { name: group, exact: true }).getByRole("button", { name: new RegExp(`^${id} `) })).toBeVisible();
  }
  async changeStatus(from: KaneoGroup, to: KaneoGroup): Promise<void> {
    await this.tasks().getByRole("button", { name: `Change status: ${from}`, exact: true }).click();
    await this.page.getByRole("menuitem", { name: to, exact: true }).click();
    await expect(this.tasks().getByRole("button", { name: `Change status: ${to}`, exact: true })).toBeVisible();
  }
  async failNextStatusChange(): Promise<void> { this.fixture.failNextStatusChange(); }
  async shouldShowStatusError(): Promise<void> { await expect(this.tasks().getByRole("alert")).toContainText("Couldn’t save status"); }
  async shouldHaveStatusWrites(id: string, statuses: string[]): Promise<void> {
    expect(this.fixture.statusWrites).toEqual(statuses.map(status => ({ id: id.toLowerCase(), status })));
    await this.shouldKeepConnectionServerSide();
  }
  async copyWorktreeName(): Promise<void> {
    await this.page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await this.tasks().getByRole("button", { name: "Copy suggested worktree name", exact: true }).click();
  }
  async shouldHaveCopiedWorktreeName(name: string): Promise<void> {
    await expect.poll(() => this.page.evaluate(() => navigator.clipboard.readText())).toBe(name);
  }
  async openComments(): Promise<void> { await this.tasks().getByRole("tab", { name: /^Comments/ }).click(); }
  async shouldShowComment(author: string, text: string): Promise<void> {
    const comment = this.tasks().getByRole("article").filter({ hasText: text });
    await expect(comment.getByText(author, { exact: true })).toBeVisible();
    await expect(comment.getByText(text, { exact: true })).toBeVisible();
  }
  async backToList(): Promise<void> { await this.tasks().getByRole("button", { name: "Back to task list", exact: true }).click(); }
  async holdNextTasks(project: KaneoProject): Promise<void> { this.fixture.holdNextTasks(project); }
  async shouldHavePendingTasks(project: KaneoProject): Promise<void> {
    await expect.poll(() => this.fixture.hasPendingTasks(project)).toBe(true);
  }
  async releaseTasks(project: KaneoProject): Promise<void> {
    await this.fixture.releaseTasks(project);
    await expect.poll(() => this.pendingTasks.size).toBe(0);
    // Let the received RPC response run through React before the stale-result assertion.
    await this.page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  }
  async refresh(): Promise<void> { await this.panel().getByRole("button", { name: "Refresh tasks", exact: true }).click(); }
  async failNextRead(status: 401 | 503): Promise<void> { this.fixture.failNextRead(status); }
  async shouldShowReadError(status: 401 | 503): Promise<void> {
    const alert = this.tasks().getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(status === 401 ? /auth|credential|unauthorized|401/i : /unavailable|503/i);
    await expect(alert.getByRole("button", { name: "Retry", exact: true })).toBeVisible();
  }
  async restoreService(): Promise<void> { this.fixture.restore(); }
  async retry(): Promise<void> { await this.tasks().getByRole("button", { name: "Retry", exact: true }).click(); }
  async emptyProject(project: KaneoProject): Promise<void> { this.fixture.emptyProject(project); }
  async shouldShowEmptyProject(): Promise<void> {
    await expect(this.tasks().getByText("No tasks in this project.", { exact: true })).toBeVisible();
    for (const group of ["Todo", "In progress", "In review", "Backlog"] as const) await this.shouldHaveGroup(group, 0, group !== "Backlog");
    const emptyGroups = this.tasks().getByText("No tasks", { exact: true });
    await expect(emptyGroups).toHaveCount(3);
    for (const label of await emptyGroups.all()) {
      await expect(label).toHaveCSS("padding-left", "32px");
      await expect(label).toHaveCSS("padding-top", "8px");
      await expect(label).toHaveCSS("font-size", "12px");
    }
    await this.shouldShowOnlyTasks([]);
  }
  async shouldUseReadOnlyHostConnection(): Promise<void> {
    expect(this.fixture.requests.length).toBeGreaterThan(0);
    for (const request of this.fixture.requests) {
      expect(request.method).toBe("GET");
      expect(request.authorization).toBe(`Bearer ${this.fixture.apiKey}`);
      expect(request.path).toMatch(/^\/api\//);
    }
    await this.shouldKeepConnectionServerSide();
  }
  private async shouldKeepConnectionServerSide(): Promise<void> {
    await Promise.all([...this.responseBodies]);
    const traffic = this.traffic.join("\n");
    expect(traffic).not.toContain(this.fixture.apiKey);
    expect(traffic).not.toContain(this.fixture.apiUrl);
    expect(traffic).not.toContain("cloud.kaneo.app");
  }
  async shouldHaveTabCount(count: number): Promise<void> { await expect(this.page.getByRole("tab", { name: "Tasks", exact: true })).toHaveCount(count); }
}
