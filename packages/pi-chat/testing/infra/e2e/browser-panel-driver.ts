import { expect, type Page } from "@playwright/test";

/** Shared shell layout, independent of panel content. */
export class BrowserPanelDriver {
  constructor(private readonly page:Page) {}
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
