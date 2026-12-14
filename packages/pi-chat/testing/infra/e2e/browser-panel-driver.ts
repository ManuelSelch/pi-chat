import { expect, type Page } from "@playwright/test";

/** Shared shell layout, independent of panel content. */
export class BrowserPanelDriver {
  constructor(private readonly page:Page) {}
  async shouldShowUsageAndActivityAtHome(): Promise<void> {
    const toggle = this.page.getByRole("button", { name: "Toggle side panel" });
    await expect(toggle).toBeVisible();
    if (await toggle.getAttribute("aria-expanded") === "false") await toggle.click();
    const panel = this.page.getByRole("complementary", { name: "Side panel" });
    await expect(panel).toHaveAttribute("data-single-tab", "false");
    await expect(panel.getByRole("tab")).toHaveCount(2);
    const usage = panel.getByRole("tab", { name: "Usage", exact: true });
    const activity = panel.getByRole("tab", { name: "Activity", exact: true });
    await expect(usage).toBeVisible();
    await expect(activity).toBeVisible();
    await usage.click();
    await this.shouldShowToolbarRefresh("Usage", "Rescan sessions");
    await expect(panel.getByRole("status", { name: "Loading usage" })
      .or(panel.getByRole("region", { name: "Usage content", exact: true }))
      .or(panel.getByText("No usage yet", { exact: true }))).toBeVisible();
    await activity.click();
    await this.shouldShowToolbarRefresh("Activity", "Refresh activity");
    const reports = panel.getByRole("radiogroup", { name: "Activity report" });
    await expect(reports).toBeVisible();
    await expect(reports.getByText("Tools", { exact: true })).toBeVisible();
    await expect(reports.getByRole("radio", { name: "Tools", exact: true })).toBeChecked();
    await expect(reports.getByText("Messages", { exact: true })).toBeVisible();
    await expect(panel.getByRole("combobox", { name: "Session or project" })).toBeVisible();
    await expect(panel.getByRole("tab", { name: "Changes", exact: true })).toHaveCount(0);
    await expect(this.page.getByRole("navigation", { name: "Changed files" })).toHaveCount(0);
    await toggle.click();
    await expect(panel).toHaveCount(0);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  }
  async toggle(): Promise<void> { await this.page.getByRole("button", {name:"Toggle side panel",exact:true}).click(); }
  async shouldBeClosed(): Promise<void> {
    await expect(this.page.getByRole("complementary", {name:"Side panel",exact:true})).toHaveCount(0);
    await expect(this.page.getByRole("button", {name:"Toggle side panel",exact:true})).toHaveAttribute("aria-expanded", "false");
  }
  async shouldSelect(tab: string): Promise<void> {
    const panel = this.page.getByRole("complementary", {name:"Side panel",exact:true});
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("tab", {name:tab,exact:true})).toHaveAttribute("aria-selected", "true");
    await expect(panel.getByRole("tabpanel", {name:tab,exact:true})).toBeVisible();
  }
  async select(tab: string): Promise<void> {
    await this.page.getByRole("tablist", { name: "Panel views", exact: true })
      .getByRole("tab", { name: tab, exact: true }).click();
  }
  async shouldShowTabLabel(name: string, shown: boolean): Promise<void> {
    const strip = this.page.getByRole("tablist", { name: "Panel views", exact: true });
    const tab = strip.getByRole("tab", { name, exact: true });
    const label = tab.getByText(name, { exact: true });
    await expect(tab).toBeVisible();
    if (shown) await expect(label).toBeVisible();
    else await expect(label).toBeHidden();
  }
  async shouldCenterTabIcon(name: string): Promise<void> {
    const tab = this.page.getByRole("tab", { name, exact: true });
    const icon = tab.locator("svg");
    await expect.poll(async () => {
      const [hitArea, glyph] = await Promise.all([tab.boundingBox(), icon.boundingBox()]);
      if (!hitArea || !glyph) return Infinity;
      return Math.max(Math.abs(hitArea.x + hitArea.width / 2 - glyph.x - glyph.width / 2),
        Math.abs(hitArea.y + hitArea.height / 2 - glyph.y - glyph.height / 2));
    }).toBeLessThanOrEqual(1);
  }
  async shouldShowToolbarRefresh(panel: string, label: string): Promise<void> {
    await expect(this.page.getByRole("group", { name: `${panel} toolbar`, exact: true })
      .getByRole("button", { name: label, exact: true })).toBeVisible();
  }
  async shouldFitTabsWithoutScrolling(): Promise<void> {
    const strip = this.page.getByRole("tablist", { name: "Panel views", exact: true });
    await expect.poll(() => strip.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  async shouldScrollTabsWithoutScrollbar(): Promise<void> {
    const strip = this.page.getByRole("tablist", { name: "Panel views", exact: true });
    await expect(strip).toHaveCSS("scrollbar-width", "none");
    await expect(strip).toHaveCSS("overflow-x", "auto");
    await expect.poll(() => strip.evaluate(el => {
      el.scrollLeft = el.scrollWidth;
      return el.scrollLeft;
    })).toBeGreaterThan(0);
  }
  async expand() { await this.page.getByRole("button",{name:"Expand side panel",exact:true}).click(); }
  async restore() { await this.page.getByRole("button",{name:"Restore split view",exact:true}).click(); }
  async restoreWithEscape() { await this.page.getByRole("button",{name:"Restore split view",exact:true}).press("Escape"); }
  async shouldBeExpanded() {
    const panel = this.page.getByRole("complementary",{name:"Side panel"});
    await expect(panel).toHaveAttribute("data-expanded","true");
    await expect(this.page.getByRole("button",{name:"Toggle side panel"})).toHaveCount(0);
    await expect(this.page.getByRole("button",{name:"Restore split view"})).toBeFocused();
    await expect(this.page.getByRole("main",{includeHidden:true})).toHaveAttribute("inert","");
    await expect(this.page.getByRole("textbox",{name:"Message Pi",includeHidden:true})).toBeHidden();
    const box = await panel.boundingBox();
    expect(box).not.toBeNull();
    const viewport = this.page.viewportSize()!;
    expect(box!.width).toBeCloseTo(viewport.width-box!.x,0);
    expect(box!.y).toBeCloseTo(58,0);
    expect(box!.height).toBeCloseTo(viewport.height-58,0);
    await expect(panel.getByRole("tablist")).toHaveCount(1);
    await expect(panel.getByRole("tab", {name:"Changes",exact:true})).toBeVisible();
    await expect(panel.getByRole("tab", {name:"Files",exact:true})).toBeVisible();
  }
  async shouldBeSplit() {
    await expect(this.page.getByRole("complementary",{name:"Side panel"})).toHaveAttribute("data-expanded","false");
    await expect(this.page.getByRole("button",{name:"Toggle side panel"})).toBeVisible();
    await expect(this.page.getByRole("button",{name:"Expand side panel"})).toBeFocused();
    await expect(this.page.getByRole("textbox",{name:"Message Pi",exact:true})).toBeVisible();
  }
}
