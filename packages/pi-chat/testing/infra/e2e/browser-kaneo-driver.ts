import type { Page } from "@playwright/test";

export type KaneoProject = "Pi Chat" | "StudioPilot";
export type KaneoGroup = "Todo" | "In progress" | "In review" | "Backlog";

/** Scenario draft only. Every missing operation throws; no browser/backend mechanics are implemented. */
export class BrowserKaneoDriver {
  constructor(private readonly page: Page) {}

  private pending(operation: string): never {
    // Retain the same page as the existing application drivers; do not create another browser harness.
    void this.page;
    throw new Error(`Kaneo scenario scaffold: ${operation} is not implemented`);
  }

  /** Missing: isolated fake Kaneo HTTP service, host-only test credentials and catalog injection. */
  prepareService(): Promise<void> { return this.pending("prepareService"); }
  /** Open the shared panel's Tasks tab, not a feature-owned drawer or window. */
  open(): Promise<void> { return this.pending("open"); }
  saveProject(_project: KaneoProject): Promise<void> { return this.pending("saveProject"); }
  shouldNeedProject(): Promise<void> { return this.pending("shouldNeedProject"); }
  shouldHaveProject(_project: KaneoProject): Promise<void> { return this.pending("shouldHaveProject"); }
  /** Required task rows are visible; unrelated rows may also exist. */
  shouldShowTasks(_ids: readonly string[]): Promise<void> { return this.pending("shouldShowTasks"); }
  /** Exact visible task IDs: rejects stale rows from another repository. */
  shouldShowOnlyTasks(_ids: readonly string[]): Promise<void> { return this.pending("shouldShowOnlyTasks"); }
  shouldHaveGroup(_group: KaneoGroup, _count: number, _expanded: boolean): Promise<void> { return this.pending("shouldHaveGroup"); }
  toggleGroup(_group: KaneoGroup): Promise<void> { return this.pending("toggleGroup"); }
  search(_query: string): Promise<void> { return this.pending("search"); }
  shouldShowSearchResults(_ids: readonly string[]): Promise<void> { return this.pending("shouldShowSearchResults"); }
  selectTask(_id: string): Promise<void> { return this.pending("selectTask"); }
  shouldShowDetails(_details: { title: string; status: KaneoGroup; assignee: string; description: string; criteria: readonly string[] }): Promise<void> { return this.pending("shouldShowDetails"); }
  openComments(): Promise<void> { return this.pending("openComments"); }
  shouldShowComment(_author: string, _text: string): Promise<void> { return this.pending("shouldShowComment"); }
  backToList(): Promise<void> { return this.pending("backToList"); }
  /** Gates capture real host-to-fake-service requests, not browser DOM responses. */
  holdNextTasks(_project: KaneoProject): Promise<void> { return this.pending("holdNextTasks"); }
  shouldHavePendingTasks(_project: KaneoProject): Promise<void> { return this.pending("shouldHavePendingTasks"); }
  releaseTasks(_project: KaneoProject): Promise<void> { return this.pending("releaseTasks"); }
  refresh(): Promise<void> { return this.pending("refresh"); }
  failNextRead(_status: 401 | 503): Promise<void> { return this.pending("failNextRead"); }
  shouldShowReadError(_status: 401 | 503): Promise<void> { return this.pending("shouldShowReadError"); }
  restoreService(): Promise<void> { return this.pending("restoreService"); }
  retry(): Promise<void> { return this.pending("retry"); }
  emptyProject(_project: KaneoProject): Promise<void> { return this.pending("emptyProject"); }
  shouldShowEmptyProject(): Promise<void> { return this.pending("shouldShowEmptyProject"); }
  /** Assert captured upstream calls contain no mutations and browser traffic contains no API secret. */
  shouldUseReadOnlyHostConnection(): Promise<void> { return this.pending("shouldUseReadOnlyHostConnection"); }
  shouldHaveTabCount(_count: number): Promise<void> { return this.pending("shouldHaveTabCount"); }
}
