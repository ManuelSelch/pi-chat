import { expect, type Page } from "@playwright/test";

export async function launchPanelPlugin(page: Page, name: string) {
  await page.getByRole("button", { name: "Open plugin tab", exact: true }).click();
  await page.getByRole("menuitem", { name, exact: true }).click();
}

/** Shared shell layout, independent of panel content. */
export class BrowserPanelDriver {
  constructor(private readonly page:Page) {}
  async shouldShowUsageAndActivityAtHome(): Promise<void> {
    const toggle = this.page.getByRole("button", { name: "Toggle side panel" });
    await expect(toggle).toBeVisible();
    if (await toggle.getAttribute("aria-expanded") === "false") await toggle.click();
    const panel = this.page.getByRole("complementary", { name: "Side panel" });
    await expect(panel).toHaveAttribute("data-single-tab", "false");
    await panel.getByRole("button", { name: "Open plugin tab", exact: true }).click();
    await expect(this.page.getByRole("menuitem", { name: "Activity", exact: true })).toBeVisible();
    await expect(this.page.getByRole("menuitem", { name: "Terminal", exact: true })).toHaveCount(0);
    await this.page.getByRole("menuitem", { name: "Usage", exact: true }).click();
    await this.shouldSelect("Usage");
    await this.shouldShowToolbarRefresh("Usage", "Rescan sessions");
    await expect(panel.getByRole("status", { name: "Loading usage" })
      .or(panel.getByRole("region", { name: "Usage content", exact: true }))
      .or(panel.getByText("No usage yet", { exact: true }))).toBeVisible();
    await this.openPlugin("Activity");
    await this.shouldSelect("Activity");
    await expect(panel.getByRole("tab", { name: "Usage", exact: true })).toBeVisible();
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
  async openPlugin(name: string) { await launchPanelPlugin(this.page, name); }
  async shouldShowCompactTabLabel(name: string): Promise<void> {
    const tab = this.page.getByRole("tablist", { name: "Panel views", exact: true }).getByRole("tab", { name, exact: true });
    const label = tab.getByText(name, { exact: true });
    await expect(label).toBeVisible();
    await expect(label).toHaveCSS("font-size", "12px");
  }
  async shouldInsetTabContent(name: string): Promise<void> {
    const strip = this.page.getByRole("tablist", { name: "Panel views", exact: true });
    const tab = strip.getByRole("tab", { name, exact: true });
    const close = strip.getByRole("button", { name: `Close ${name}`, exact: true });
    await expect.poll(async () => {
      const [frame, icon, closeIcon] = await Promise.all([
        tab.locator("..").boundingBox(), tab.locator("svg").boundingBox(), close.locator("svg").boundingBox(),
      ]);
      if (!frame || !icon || !closeIcon) return 0;
      return Math.min(icon.x - frame.x, frame.x + frame.width - closeIcon.x - closeIcon.width);
    }).toBeGreaterThanOrEqual(8);
  }
  async shouldKeepLauncherInView(): Promise<void> {
    await expect(this.page.getByRole("button", { name: "Open plugin tab", exact: true })).toBeInViewport({ ratio: 1 });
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
