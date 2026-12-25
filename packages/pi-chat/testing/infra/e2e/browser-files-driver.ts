import { execFileSync } from "node:child_process";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { expect, type Page } from "@playwright/test";

/** Project fixture operations and browser mechanics for the Files panel. */
export class BrowserFilesDriver {
  private treeScroll?: number;
  private controls?:{refresh:{x:number;y:number}|null;view:{x:number;y:number}|null};
  private readonly toolResults: string[] = [];
  constructor(private readonly page:Page,private readonly projectPath:string) {
    page.on("websocket", socket => socket.on("framereceived", ({payload}) => {
      if (typeof payload !== "string") return;
      const frame = JSON.parse(payload);
      if (frame.event !== "tool.updated" || !/^files_(open|see)$/.test(frame.data.tool.name)) return;
      if (frame.data.tool.status === "success") this.toolResults.push(frame.data.tool.outputText);
    }));
  }
  async prepareAgentReadme() {
    await writeFile(join(this.projectPath,"README.md"),Array.from({length:25},(_,index)=>index===9 ? "Selected README phrase" : `README fixture line ${index+1}`).join("\n"));
  }
  async shouldReportAgentResult(text:string) {
    await expect.poll(()=>this.toolResults.at(-1)).toBe(text);
  }
  async shouldNotInterruptComposer() {
    await expect(this.page.getByRole("textbox",{name:"Message Pi"})).toBeFocused();
    await expect(this.page.getByRole("complementary",{name:"Side panel"})).toHaveAttribute("data-stacked","false");
  }
  async shouldNotOpen() {
    await expect(this.page.getByRole("region",{name:"File viewer",exact:true})).toHaveCount(0);
  }
  async selectReadmePhrase() {
    const selected = await this.source("README.md").locator('[data-line="10"]').evaluate(element=>{
      const range=document.createRange();
      range.selectNodeContents(element);
      const selection=document.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      return selection.toString();
    });
    expect(selected).toBe("Selected README phrase");
  }
  private tree() {return this.page.getByRole("navigation",{name:"Project files",exact:true});}
  private source(path="src/main.ts") {return this.page.getByRole("region",{name:"Source for "+path,exact:true});}
  private preview(path:string) {return this.page.getByRole("region",{name:"Markdown preview for "+path,exact:true});}
  private markdownView() {return this.page.getByRole("region",{name:"File viewer",exact:true}).getByRole("radiogroup",{name:"Markdown view",exact:true});}
  private async showTree() {
    const toggle=this.page.getByRole("button",{name:/^(Show|Hide) file tree$/});
    if(await toggle.isVisible() && await toggle.getAttribute("aria-expanded")==="false") await toggle.click();
    await expect(this.tree()).toBeVisible();
  }
  private async hideTree() {
    const backdrop=this.page.getByRole("button",{name:"Close file tree",exact:true});
    if (await backdrop.isVisible()) {
      await this.tree().press("Escape");
      await expect(backdrop).toBeHidden();
    }
  }
  async prepareFiles() {
    await mkdir(join(this.projectPath,"src"),{recursive:true});
    await writeFile(join(this.projectPath,"src","main.ts"),'export const value = "hello";\nexport const next = 2;\n');
    await writeFile(join(this.projectPath,"README.md"),"# Example\n");
    await writeFile(join(this.projectPath,"binary.dat"),Buffer.from([65,0,66]));
  }
  async prepareScrollableFiles() {
    await this.prepareFiles();
    await Promise.all(Array.from({length:48},(_,index)=>writeFile(join(this.projectPath,"src",`sample-${index}.ts`),"export {};\n")));
  }
  async rememberTreeScroll() {
    await this.showTree();
    this.treeScroll=await this.tree().evaluate(element=>{element.scrollTop=180;return element.scrollTop;});
    expect(this.treeScroll).toBeGreaterThan(0);
  }
  async shouldRememberTreeScroll() {
    await this.showTree();
    await expect(this.tree().getByRole("button",{name:"src",exact:true})).toHaveAttribute("aria-expanded","true");
    await expect.poll(()=>this.tree().evaluate(element=>element.scrollTop)).toBe(this.treeScroll);
    await this.hideTree();
  }
  async prepareLinkedFiles() {
    await this.prepareFiles();
    await writeFile(join(this.projectPath,"src","long.ts"),Array.from({length:140},(_,index)=>"export const line"+(index+1)+" = "+(index+1)+";").join("\n"));
    await writeFile(join(this.projectPath,"report.pdf"),"%PDF-1.7\nASCII PDF fixture");
    await writeFile(join(this.projectPath,"image.svg"),'<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  }
  linkedFileReply() {
    return [
      "[Source line](src/main.ts#L2)",
      "[Long range](src/long.ts#L90-L92)",
      "[Absolute source]("+join(this.projectPath,"src","main.ts")+"#L1)",
      "[Whole file](src/main.ts)",
      "[Missing file](missing.ts)",
      "[PDF](report.pdf)",
      "[Image](image.svg)",
      "[Outside project]("+join(this.projectPath,"..","outside.ts")+")",
      "[Invalid line](src/main.ts#L99)",
    ].join("\n\n");
  }
  async followTranscriptLink(label:string) {
    await this.page.getByRole("main").getByRole("link",{name:label,exact:true}).click();
  }
  async shouldShowLineTarget(path:string,line:number,endLine=line) {
    await expect(this.fileTab(path, true).or(this.fileTab(path, false))).toHaveAttribute("aria-selected","true");
    const source=this.source(path);
    for(let number=line;number<=endLine;number++) {
      const row=source.locator('[data-line="'+number+'"][data-selected-line]');
      await expect(row).toBeVisible();
      await expect(row).toBeInViewport();
    }
  }
  async shouldShowNoLineTarget(path:string) {
    await expect(this.source(path)).toBeVisible();
    await expect(this.source(path).locator("[data-selected-line]")).toHaveCount(0);
  }
  async shouldShowLinkError(message:string) {
    await expect(this.page.getByRole("alert").filter({hasText:message})).toBeVisible();
  }
  async scrollLinkedSourceAway() {
    await this.source("src/long.ts").locator(".overflow-auto").evaluate(element=>{element.scrollTop=0;});
    await expect(this.source("src/long.ts").locator('[data-line="90"]')).not.toBeInViewport();
  }
  async prepareExplorerFiles() {
    await this.prepareFiles();
    execFileSync("git",["init","--quiet",this.projectPath]);
    await mkdir(join(this.projectPath,"tests"));
    await mkdir(join(this.projectPath,"docs"));
    await mkdir(join(this.projectPath,"dist"));
    await mkdir(join(this.projectPath,".cache"));
    await writeFile(join(this.projectPath,".env"),"SECRET=example");
    await writeFile(join(this.projectPath,".gitignore"),"dist/\n*.log\n");
    await writeFile(join(this.projectPath,"build.log"),"generated");
    await writeFile(join(this.projectPath,"tests","main.test.ts"),"// Test\n");
    await writeFile(join(this.projectPath,"docs","review.md"),"# Review\n");
  }
  async shouldShowCleanCompactExplorer() {
    await this.showTree();
    await expect(this.tree()).toHaveCSS("scrollbar-width","none");
    for(const path of [".env",".gitignore",".cache","dist","build.log"])
      await expect(this.tree().getByRole("button",{name:path,exact:true})).toHaveCount(0);
    await expect(this.tree().getByRole("button",{name:"src",exact:true}).locator(".tabler-icon-folder-open")).toBeVisible();
    for(const [folder,path,icon] of [["tests","tests/main.test.ts","test-pipe"],["docs","docs/review.md","book"]]) {
      const row=this.tree().getByRole("button",{name:folder,exact:true});
      await expect(row.locator(".tabler-icon-folder")).toBeVisible();
      await row.click();
      await expect(this.tree().getByRole("button",{name:path,exact:true}).locator(".tabler-icon-"+icon)).toBeVisible();
    }
    const row=this.tree().getByRole("button",{name:"src/main.ts",exact:true});
    await expect(row).toHaveAttribute("aria-current","page");
    await expect(row.locator(".tabler-icon-code")).toBeVisible();
    expect(await row.evaluate(element=>getComputedStyle(element).fontSize)).toBe("12px");
    expect((await row.boundingBox())!.height).toBeLessThanOrEqual(26);
    const viewer=this.page.getByRole("region",{name:"File viewer",exact:true});
    await expect(viewer.getByText("main.ts",{exact:true})).toBeVisible();
    await expect(viewer.getByText("src",{exact:true})).toBeVisible();
    await expect(this.tree().getByRole("switch")).toHaveCount(0);
    await this.hideTree();
  }
  async useCategories() {
    await this.showTree();
    await this.page.getByRole("group",{name:"File browser",exact:true}).locator("label").filter({hasText:/^Categories$/}).click();
    await expect(this.tree().getByRole("button",{name:"Source",exact:true})).toBeVisible();
    await this.hideTree();
  }
  async useFolders() {
    await this.showTree();
    await this.page.getByRole("group",{name:"File browser",exact:true}).locator("label").filter({hasText:/^Folders$/}).click();
    await this.hideTree();
  }
  async shouldShowWholeProjectCategories() {
    await this.showTree();
    await expect(this.tree().getByRole("button",{name:"Tests",exact:true})).toHaveAttribute("aria-expanded","false");
    await expect(this.tree().getByRole("button",{name:"Docs",exact:true})).toHaveAttribute("aria-expanded","false");
    await this.tree().getByRole("button",{name:"Tests",exact:true}).click();
    await expect(this.tree().getByRole("button",{name:"tests/main.test.ts",exact:true})).toBeVisible();
    await expect(this.tree().getByRole("button",{name:"src/main.ts",exact:true})).toHaveAttribute("aria-current","page");
    await this.hideTree();
  }
  async shouldRememberCategories() {
    await this.showTree();
    await expect(this.page.getByRole("radio",{name:"Categories",exact:true})).toBeChecked();
    await expect(this.tree().getByRole("button",{name:"Source",exact:true})).toBeVisible();
    await expect(this.tree().getByRole("button",{name:"Tests",exact:true})).toHaveAttribute("aria-expanded","true");
    await this.hideTree();
  }
  async expectedReviewBatch() {
    const bytes=await readFile(join(this.projectPath,"src","main.ts"));
    const hash=createHash("sha256").update(bytes).digest("hex");
    return {
      prompt:"#### **main.ts**\n\n> Handle empty values.",
      hiddenContext:"Please address the review feedback in the accompanying user message. Exact review anchors:\n\n"+JSON.stringify({
        kind:"file",source:"current working-tree files (not a Git diff)",
        comments:[{path:"src/main.ts",line:1,contentSha256:hash,excerpt:'export const value = "hello";',body:"Handle empty values."}],
      },null,2),
    };
  }
  async open() {
    const toggle = this.page.getByRole("button", { name: "Toggle side panel", exact: true });
    if (await toggle.getAttribute("aria-expanded") === "false") await toggle.click();
    if (!await this.page.getByRole("region",{name:"File viewer",exact:true}).isVisible())
      await this.page.getByRole("tab",{name:"Files",exact:true}).click();
    await this.showTree();
    await this.hideTree();
  }
  async close() {await this.page.getByRole("button",{name:"Toggle side panel",exact:true}).click();}
  async returnToFiles() {
    await this.page.getByRole("tab",{name:"Files",exact:true}).click();
  }
  async shouldShowFullWidthTree() {
    const browser=this.page.getByRole("group",{name:"File browser",exact:true});
    await expect(this.tree()).toBeVisible();
    await expect(this.page.getByRole("region",{name:"File viewer",exact:true})).toHaveCount(0);
    await expect(this.page.getByRole("button",{name:/^(Show|Hide) file tree$/})).toHaveCount(0);
    await expect(this.page.getByRole("separator",{name:"Resize file tree",exact:true})).toHaveCount(0);
    expect((await this.tree().boundingBox())!.width).toBeCloseTo((await browser.boundingBox())!.width,0);
  }
  async chooseSource() {
    await this.showTree();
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
    await this.showTree();
    await expect(this.tree().getByRole("button",{name:"src/main.ts",exact:true})).toHaveAttribute("aria-current","page");
    await this.hideTree();
    await expect(this.page.getByRole("textbox",{name:"Project-relative file path"})).toHaveCount(0);
    await expect(this.page.getByRole("button",{name:"Open",exact:true})).toHaveCount(0);
  }
  async prepareMarkdownPreviewFiles() {
    await mkdir(join(this.projectPath,"docs"),{recursive:true});
    await mkdir(join(this.projectPath,"src"),{recursive:true});
    await writeFile(join(this.projectPath,"src","main.ts"),'export const value = "hello";\n');
    await writeFile(join(this.projectPath,"docs","guide.md"),[
      "# Review guide",
      "",
      "```typescript",
      "const reviewCount: number = 42;",
      "```",
      "",
      "| Stage | Owner |",
      "| --- | --- |",
      "| Review | Maintainer |",
      "",
      "```mermaid",
      "flowchart LR",
      "  Draft --> Review --> Approved",
      "```",
      "",
      ...Array.from({length:12},(_,index)=>"Review guidance "+index+".\n"),
    ].join("\n"));
  }
  async chooseGuide() {
    await this.showTree();
    const docs=this.tree().getByRole("button",{name:"docs",exact:true});
    if(await docs.getAttribute("aria-expanded")==="false") await docs.click();
    await this.tree().getByRole("button",{name:"docs/guide.md",exact:true}).click();
    await expect(this.source("docs/guide.md")).toBeVisible();
  }
  async shouldDefaultToSource(path:string) {
    await expect(this.markdownView().getByRole("radio",{name:"Source",exact:true})).toBeChecked();
    await expect(this.source(path)).toBeVisible();
    await expect(this.preview(path)).toHaveCount(0);
  }
  async selectMarkdownView(view:"Source"|"Preview") {
    await this.markdownView().locator("label").filter({hasText:new RegExp("^"+view+"$")}).click();
    await expect(this.markdownView().getByRole("radio",{name:view,exact:true})).toBeChecked();
  }
  async shouldRenderWholeDocument(path:string) {
    const preview=this.preview(path);
    await expect(preview).toBeVisible();
    await expect(preview.getByText("Add comments in Source",{exact:true})).toHaveCount(0);
    await expect(preview.getByRole("heading",{name:"Review guide",exact:true})).toBeVisible();
    const code=preview.locator("pre code").filter({hasText:"const reviewCount: number = 42;"});
    await expect(code).toBeVisible();
    const keyword=code.locator(".hljs-keyword").filter({hasText:/^const$/});
    await expect(keyword).toBeVisible();
    await expect.poll(()=>keyword.evaluate(element=>getComputedStyle(element).color!==getComputedStyle(element.parentElement!).color)).toBe(true);
    await expect(preview.getByRole("table")).toContainText("Maintainer");
    const diagram=preview.locator("svg").filter({hasText:"Approved"});
    await expect(diagram).toBeVisible();
    await expect(preview).toContainText("Review guidance 11.");
    // The complete document renders while the source surface stays mounted but hidden.
    await expect(this.page.locator(`[aria-label="File viewer"] [inert] [aria-label=${JSON.stringify("Source for "+path)}]`)).toHaveCount(1);
  }
  private async headerControlsBox() {
    const refresh=await this.page.getByRole("button",{name:"Refresh files",exact:true}).boundingBox();
    const mode=this.markdownView();
    const header=await mode.locator("xpath=ancestor::header[1]").boundingBox();
    expect(header!.height).toBeLessThanOrEqual(40);
    return {refresh,view:await mode.boundingBox()};
  }
  async rememberHeaderControls() {this.controls=await this.headerControlsBox();}
  async shouldKeepHeaderControls() {
    const now=await this.headerControlsBox();
    for(const key of ["refresh","view"] as const) {
      const before=this.controls![key]!,after=now[key]!;
      expect(Math.abs(after.x-before.x)).toBeLessThanOrEqual(2);
      expect(Math.abs(after.y-before.y)).toBeLessThanOrEqual(2);
    }
  }
  async shouldDisableWrappingInPreview() {
    const options=this.page.getByRole("button",{name:"View options",exact:true});
    await options.click();
    await expect(this.page.getByRole("menuitemcheckbox",{name:"Wrap long lines",exact:true})).toBeDisabled();
    await this.page.keyboard.press("Escape");
    await expect(this.page.getByRole("radiogroup",{name:"Markdown view",exact:true}).locator(".tabler-icon-eye")).toBeVisible();
    await expect(this.page.getByRole("radiogroup",{name:"Markdown view",exact:true}).locator(".tabler-icon-code")).toBeVisible();
  }
  async shouldRestoreSourceActions() {
    await this.page.getByRole("button",{name:"View options",exact:true}).click();
    await expect(this.page.getByRole("menuitemcheckbox",{name:"Wrap long lines",exact:true})).toBeEnabled();
    await this.page.keyboard.press("Escape");
  }
  async beginComment(body:string) {
    // Worker highlighting replaces the initial plain rows; wait before targeting a gutter.
    const keyword=this.source().locator("[data-line] span").filter({hasText:/^export$/}).first();
    await expect(keyword).toBeVisible();
    await expect.poll(()=>keyword.evaluate(element=>getComputedStyle(element).color!==getComputedStyle(element.parentElement!).color)).toBe(true);
    await this.beginGutterComment(body);
  }
  async beginGutterComment(body:string,path?:string) {
    const source=this.source(path);
    const gutter=source.locator("[data-column-number]").first();
    await this.page.getByRole("button",{name:"View options",exact:true}).hover();
    await gutter.hover();
    await source.getByRole("button",{name:"Add line comment",exact:true}).click();
    await this.page.getByRole("textbox",{name:"Review comment",exact:true}).fill(body);
  }
  async saveComment() {await this.page.getByRole("button",{name:"Save comment",exact:true}).click();}
  async shouldHaveDraft(body:string) {await expect(this.page.getByRole("textbox",{name:"Review comment",exact:true})).toHaveValue(body);}
  async switchToReadme() {
    await this.showTree();
    await this.tree().getByRole("button",{name:"README.md",exact:true}).click();
    await expect(this.source("README.md")).toBeVisible();
  }
  private fileTab(path:string,preview:boolean) {
    return this.page.getByRole("tab",{name:path+(preview ? " (preview)" : ""),exact:true});
  }
  async shouldPreview(path:string) {
    await expect(this.fileTab(path,true)).toHaveAttribute("aria-selected","true");
    await expect(this.page.getByRole("tab",{name:/ \(preview\)$/})).toHaveCount(1);
  }
  async shouldNotHaveTab(path:string) {
    await expect(this.fileTab(path,true).or(this.fileTab(path,false))).toHaveCount(0);
  }
  async keepPreview(path:string) {
    await this.page.getByRole("button",{name:`Keep ${path} open`,exact:true}).click();
    await expect(this.fileTab(path,false)).toHaveAttribute("aria-selected","true");
  }
  async closeFileTab(path:string) {
    await this.page.getByRole("button",{name:`Close ${path}`,exact:true}).click();
  }
  async switchPanelTabs(path="src/main.ts", preview=true) {
    await this.page.getByRole("tab",{name:"Changes",exact:true}).click();
    await this.fileTab(path,preview).click();
    await expect(this.source(path)).toBeVisible();
  }
  async shouldHaveComment(body:string) {await expect(this.source().getByText(body,{exact:true})).toBeVisible();}
  async sendComments() {await this.page.getByRole("button",{name:"Send comments",exact:true}).click();}
  async shouldClearCommentsAndShowBatchOnce() {
    await expect(this.page.getByText("0 comments",{exact:true})).toBeVisible();
    const batch=this.page.locator("[data-pi-user-message]").filter({hasText:"Handle empty values."});
    await expect(batch).toHaveCount(1);
    await expect(batch.getByRole("heading")).toHaveText("main.ts");
    await expect(batch.locator("blockquote")).toHaveText("Handle empty values.");
    await expect(batch).toHaveText("main.ts Handle empty values.");
    await expect(this.page.getByTestId("custom-message").filter({hasText:"Exact review anchors:"})).toHaveCount(0);
    await expect(batch.getByRole("button")).toHaveCount(0);
  }
  async changeSource() {await writeFile(join(this.projectPath,"src","main.ts"),'export const value = "changed";\n');}
  async shouldBlockStaleComments() {
    await expect(this.page.getByRole("alert").filter({hasText:"Remove outdated comments"}).first()).toBeVisible();
    await expect(this.page.getByRole("button",{name:"Send comments",exact:true})).toBeDisabled();
    await expect(this.page.locator("[data-pi-user-message]")).toHaveCount(0);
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
    await this.showTree();
    await this.tree().getByRole("button",{name:"binary.dat",exact:true}).click();
    await expect(this.page.getByRole("alert").filter({hasText:"Only UTF-8 text"})).toBeVisible();
  }
  async shouldResizeTreeWithKeyboard() {
    const divider=this.page.getByRole("separator",{name:"Resize file tree",exact:true});
    await expect(divider).toBeVisible();
    await divider.press("Home");

    await expect(divider).toHaveAttribute("aria-valuenow","135");
    await divider.press("Shift+ArrowRight");
    await expect(divider).toHaveAttribute("aria-valuenow","167");
    const id=await divider.getAttribute("aria-controls");
    await expect.poll(async()=>Math.round((await this.page.locator(`[id=${JSON.stringify(id)}]`).boundingBox())!.width)).toBe(167);
    await expect(this.source()).toBeVisible();
  }
  async shouldHideAndRestoreWideTree() {
    const divider=this.page.getByRole("separator",{name:"Resize file tree",exact:true});
    const width=await divider.getAttribute("aria-valuenow");
    const viewer=this.page.getByRole("region",{name:"File viewer",exact:true});
    const source=await this.source().elementHandle();
    const toolbar=this.page.getByRole("group",{name:"Files toolbar",exact:true});
    const leading=this.page.getByRole("group",{name:"Files navigation controls",exact:true});
    const hide=leading.getByRole("button",{name:"Hide file tree",exact:true});
    await expect(hide.locator(".tabler-icon-list-tree")).toBeVisible();
    const slot=(await hide.boundingBox())!;
    const refresh=(await toolbar.getByRole("button",{name:"Refresh files",exact:true}).boundingBox())!;
    const panel=(await this.page.getByRole("complementary",{name:"Side panel",exact:true}).boundingBox())!;
    expect(slot.x-panel.x).toBeLessThan(8);
    expect(slot.x+slot.width).toBeLessThan(refresh.x);
    expect(slot.height).toBe(refresh.height);

    await hide.click();

    await expect(this.tree()).toBeHidden();
    await expect(divider).toBeHidden();
    expect((await viewer.boundingBox())!.width).toBeCloseTo((await this.page.getByRole("group",{name:"File browser",exact:true}).boundingBox())!.width);

    const show=leading.getByRole("button",{name:"Show file tree",exact:true});
    expect(await show.boundingBox()).toEqual(slot);
    await show.click();

    await expect(divider).toHaveAttribute("aria-valuenow",width!);
    await expect(this.tree().getByRole("button",{name:"src/main.ts",exact:true})).toHaveAttribute("aria-current","page");
    expect(await this.source().evaluate((current,previous)=>current===previous,source!)).toBe(true);
    await source?.dispose();
  }
  async shouldUseOverlayAtMediumWidth() {
    const viewport=this.page.viewportSize()!;
    const browser=this.page.getByRole("group",{name:"File browser",exact:true});
    const divider=this.page.getByRole("separator",{name:"Resize file tree",exact:true});
    const width=()=>browser.evaluate(element=>element.getBoundingClientRect().width);
    await this.page.setViewportSize({width:700,height:viewport.height});
    const inset=700-Math.round(await width());
    if(inset>1) await this.page.setViewportSize({width:700+inset,height:viewport.height});
    await expect.poll(width).toBeGreaterThan(620);
    expect(await width()).toBeLessThan(760);

    await expect(this.tree()).toBeHidden();
    await expect(divider).toBeHidden();
    await this.showTree();

    await expect(this.page.getByRole("button",{name:"Close file tree",exact:true})).toBeVisible();
    const viewer=this.page.getByRole("region",{name:"File viewer",exact:true});
    expect((await viewer.boundingBox())!.width).toBeCloseTo(await width(),0);
    await this.hideTree();

    await expect(this.tree()).toBeHidden();
    await this.page.setViewportSize(viewport);
    await expect(divider).toBeVisible();
    await expect(this.tree().getByRole("button",{name:"src/main.ts",exact:true})).toHaveAttribute("aria-current","page");
  }
  async shouldKeepSourceReadableInCompactView() {
    await this.page.setViewportSize({width:600,height:800});
    await expect(this.page.getByRole("dialog",{name:"Sessions",exact:true})).toBeVisible();
    await this.page.getByRole("button",{name:"Close sessions",exact:true}).click();
    await expect(this.tree()).toBeHidden();
    await expect(this.page.getByRole("separator",{name:"Resize file tree",exact:true})).toBeHidden();
    await expect(this.source()).toBeVisible();
    const viewer=this.page.getByRole("region",{name:"File viewer",exact:true});
    expect((await this.source().boundingBox())!.width).toBeGreaterThan((await viewer.boundingBox())!.width-4);

    await this.showTree();
    await expect(this.tree().getByRole("button",{name:"src/main.ts",exact:true})).toHaveAttribute("aria-current","page");
    await this.tree().getByRole("button",{name:"README.md",exact:true}).click();

    await expect(this.tree()).toBeHidden();
    await expect(this.source("README.md")).toBeVisible();
    await expect(viewer.getByText("README.md",{exact:true})).toBeVisible();
    await this.showTree();
    await this.page.getByRole("button",{name:"README.md",exact:true}).press("Escape");
    await expect(this.tree()).toBeHidden();
    await expect(this.page.getByRole("button",{name:"Show file tree",exact:true})).toBeFocused();
  }
}
