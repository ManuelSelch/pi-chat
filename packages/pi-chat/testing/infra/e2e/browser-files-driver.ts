import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { expect, type Page } from "@playwright/test";

/** Project fixture operations and browser mechanics for the Files panel. */
export class BrowserFilesDriver {
  constructor(private readonly page:Page,private readonly projectPath:string) {}
  private tree() {return this.page.getByRole("navigation",{name:"Project files",exact:true});}
  private source(path="src/main.ts") {return this.page.getByRole("region",{name:"Source for "+path,exact:true});}
  async prepareFiles() {
    await mkdir(join(this.projectPath,"src"),{recursive:true});
    await writeFile(join(this.projectPath,"src","main.ts"),'export const value = "hello";\nexport const next = 2;\n');
    await writeFile(join(this.projectPath,"README.md"),"# Example\n");
    await writeFile(join(this.projectPath,"binary.dat"),Buffer.from([65,0,66]));
  }
  async expectedReviewBatch() {
    const bytes=await readFile(join(this.projectPath,"src","main.ts"));
    const hash=createHash("sha256").update(bytes).digest("hex");
    return 'Please address these file review comments.\nSource: current working-tree files (not a Git diff).\n\n"src/main.ts":1\nContent SHA-256: '+hash+'\n> export const value = "hello";\nHandle empty values.';
  }
  async open() {
    await this.page.getByRole("button",{name:"Toggle side panel",exact:true}).click();
    await this.page.getByRole("tab",{name:"Files",exact:true}).click();
    await expect(this.tree()).toBeVisible();
  }
  async close() {await this.page.getByRole("button",{name:"Toggle side panel",exact:true}).click();}
  async chooseSource() {
    const folder=this.tree().getByRole("button",{name:"src",exact:true});
    if(await folder.getAttribute("aria-expanded")==="false") await folder.click();
    await this.tree().getByRole("button",{name:"src/main.ts",exact:true}).click();
    await expect(this.source()).toBeVisible();
  }
  async shouldShowHighlightedSource() {
    const keyword=this.source().locator("[data-line] span").filter({hasText:/^export$/}).first();
    await expect(keyword).toBeVisible();
    await expect.poll(()=>keyword.evaluate(element=>getComputedStyle(element).color!==getComputedStyle(element.parentElement!).color)).toBe(true);
    await expect(this.source().locator("[data-line]").first()).toHaveText('export const value = "hello";');
    await expect(this.tree().getByRole("button",{name:"src/main.ts",exact:true})).toHaveAttribute("aria-current","page");
    await expect(this.page.getByRole("textbox",{name:"Project-relative file path"})).toHaveCount(0);
    await expect(this.page.getByRole("button",{name:"Open",exact:true})).toHaveCount(0);
  }
  async beginComment(body:string) {
    // Worker highlighting replaces the initial plain rows; wait before targeting a gutter.
    const keyword=this.source().locator("[data-line] span").filter({hasText:/^export$/}).first();
    await expect(keyword).toBeVisible();
    await expect.poll(()=>keyword.evaluate(element=>getComputedStyle(element).color!==getComputedStyle(element.parentElement!).color)).toBe(true);
    const gutter=this.source().locator("[data-column-number]").first();
    await this.page.getByRole("button",{name:"Wrap lines",exact:true}).hover();
    await gutter.hover();
    await this.source().getByRole("button",{name:"Add line comment",exact:true}).click();
    await this.page.getByRole("textbox",{name:"Review comment",exact:true}).fill(body);
  }
  async saveComment() {await this.page.getByRole("button",{name:"Save comment",exact:true}).click();}
  async shouldHaveDraft(body:string) {await expect(this.page.getByRole("textbox",{name:"Review comment",exact:true})).toHaveValue(body);}
  async switchToReadme() {
    await this.tree().getByRole("button",{name:"README.md",exact:true}).click();
    await expect(this.source("README.md")).toBeVisible();
  }
  async switchPanelTabs() {
    await this.page.getByRole("tab",{name:"Changes",exact:true}).click();
    await this.page.getByRole("tab",{name:"Files",exact:true}).click();
  }
  async shouldHaveComment(body:string) {await expect(this.source().getByText(body,{exact:true})).toBeVisible();}
  async sendComments() {await this.page.getByRole("button",{name:"Send comments",exact:true}).click();}
  async shouldClearCommentsAndShowBatchOnce() {
    await expect(this.page.getByText("0 comments",{exact:true})).toBeVisible();
    await expect(this.page.locator("[data-pi-user-message]").filter({hasText:"Please address these file review comments."})).toHaveCount(1);
  }
  async changeSource() {await writeFile(join(this.projectPath,"src","main.ts"),'export const value = "changed";\n');}
  async shouldBlockStaleComments() {
    await expect(this.page.getByRole("alert").filter({hasText:"Remove outdated comments"}).first()).toBeVisible();
    await expect(this.page.getByRole("button",{name:"Send comments",exact:true})).toBeDisabled();
    await expect(this.page.locator("[data-pi-user-message]").filter({hasText:"Please address these file review comments."})).toHaveCount(0);
  }
  async removeOutdatedComment() {await this.page.getByRole("button",{name:"Delete",exact:true}).click();}
  async removeSourceAndRefresh() {
    await unlink(join(this.projectPath,"src","main.ts"));
    await this.page.getByRole("button",{name:"Refresh files",exact:true}).click();
  }
  async shouldShowMissingFile() {
    await expect(this.page.getByRole("alert").filter({hasText:"no longer exists"})).toBeVisible();
    await expect(this.page.getByRole("button",{name:"Retry",exact:true})).toBeVisible();
  }
  async chooseBinaryAndCheckError() {
    await this.tree().getByRole("button",{name:"binary.dat",exact:true}).click();
    await expect(this.page.getByRole("alert").filter({hasText:"Only UTF-8 text"})).toBeVisible();
  }
  async shouldKeepTreeInCompactView() {
    await this.page.setViewportSize({width:600,height:800});
    await expect(this.tree()).toBeVisible();
    await expect(this.source()).toBeVisible();
    const tree=await this.tree().boundingBox(),source=await this.source().boundingBox();
    expect(tree).not.toBeNull();expect(source).not.toBeNull();
    expect(tree!.x+tree!.width).toBeLessThanOrEqual(source!.x+1);
    expect(source!.width).toBeGreaterThan(200);
  }
}
