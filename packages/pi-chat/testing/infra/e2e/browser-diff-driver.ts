import { execFileSync } from "node:child_process";
import { appendFile, mkdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, type ElementHandle, type Page } from "@playwright/test";

export class BrowserDiffDriver {
  private readonly workers:string[]=[];
  private reviewPosition?:{stream:ElementHandle<HTMLElement | SVGElement>;top:number};
  private controls?:{refresh:{x:number;y:number}|null;view:{x:number;y:number}|null};
  constructor(private readonly page:Page,private readonly projectPath:string) { page.on("worker",worker=>this.workers.push(worker.url())); }
  private diff(path:string) { return this.page.locator("diffs-container").filter({has:this.page.locator(`[data-diff-file=${JSON.stringify(path)}]`)}); }
  private async showTree() {
    const toggle=this.page.getByRole("button",{name:/^(Show|Hide) file tree$/});
    const nav=this.page.getByRole("navigation",{name:"Changed files",includeHidden:true});
    await expect(nav).toHaveCount(1);
    if(await toggle.isVisible() && await toggle.getAttribute("aria-expanded")==="false") await toggle.click();
    await expect(this.page.getByRole("navigation",{name:"Changed files"})).toBeVisible();
  }
  private async hideTree() {
    const backdrop=this.page.getByRole("button",{name:"Close file tree",exact:true});
    if(await backdrop.isVisible()) {
      const box=await backdrop.boundingBox();
      await backdrop.click({position:{x:box!.width-4,y:box!.height/2}});
    }
  }
  private stream() { return this.page.getByRole("region",{name:"All file diffs"}).locator(":scope > div").first(); }
  private async revealEndLine(path:string,text:string) {
    const line=this.diff(path).locator("[data-line]").filter({hasText:text});
    await expect.poll(async()=>{await this.stream().evaluate(element=>{element.scrollTop=element.scrollHeight;});return line.isVisible();}).toBe(true);
    return line;
  }
  async shouldUseBundledWorkers() { expect(this.workers.some(url=>url.includes("highlight.worker"))).toBe(true); }
  async expectedReviewBatch() {
    const sha=execFileSync("git",["-C",this.projectPath,"merge-base","HEAD","main"],{encoding:"utf8"}).trim();
    return {
      prompt:"#### **one.ts**\n\n> Handle the empty case.\n\n#### **two.ts**\n\n> Keep validation.",
      hiddenContext:"Please address the review feedback in the accompanying user message. Exact review anchors:\n\n"+JSON.stringify({
        kind:"diff",comparison:"refs/heads/main",
        comments:[
          {path:"one.ts",line:1,side:"old",baseCommit:sha,excerpt:"before 0",body:"Handle the empty case."},
          {path:"two.ts",line:1,side:"old",baseCommit:sha,excerpt:"before",body:"Keep validation."},
        ],
      },null,2),
    };
  }
  async beginCommentDraft(path:string,body:string) {
    await this.chooseFile(path);
    const diff=this.diff(path);
    const gutter=diff.locator("[data-column-number]").first();
    await gutter.evaluate(element=>element.scrollIntoView({block:"center",inline:"nearest"}));
    await expect(diff).toHaveCSS("pointer-events","auto");
    await gutter.hover();
    await diff.getByRole("button",{name:"Add line comment",exact:true}).click();
    await this.page.getByRole("textbox",{name:"Review comment"}).fill(body);
  }
  async rememberScrollPosition() {
    const stream = await this.stream().elementHandle();
    expect(stream).not.toBeNull();
    this.reviewPosition = {stream:stream!,top:await stream!.evaluate(element=>element.scrollTop)};
  }
  async shouldKeepScrollPosition() {
    const position = this.reviewPosition!;
    expect(await position.stream.evaluate(element=>element.isConnected)).toBe(true);
    await expect.poll(()=>this.stream().evaluate(element=>element.scrollTop)).toBeCloseTo(position.top,0);
  }
  async shouldKeepEditorEscapeLocal() {
    await this.page.getByRole("textbox",{name:"Review comment"}).press("Escape");
    await expect(this.page.getByRole("button",{name:"Restore split view",exact:true})).toBeVisible();
  }
  async shouldHaveCommentDraft(body:string) { await expect(this.page.getByRole("textbox",{name:"Review comment"})).toHaveValue(body); }
  async cancelComment() { await this.page.getByRole("button",{name:"Cancel comment"}).click(); }
  async addLineComment(path:string,body:string) {
    await this.chooseFile(path);
    const diff=this.diff(path);
    const gutter=diff.locator("[data-column-number]").first();
    await gutter.evaluate(element=>element.scrollIntoView({block:"center",inline:"nearest"}));
    await expect(diff).toHaveCSS("pointer-events","auto");
    await gutter.hover();
    await diff.getByRole("button",{name:"Add line comment",exact:true}).click();
    const editor=this.page.getByRole("textbox",{name:"Review comment"});
    await editor.fill(body);
    await this.page.getByRole("button",{name:"Save comment",exact:true}).click();
    await expect(this.page.getByRole("textbox",{name:"Review comment"})).toHaveCount(0);
    await expect(diff.getByText(body,{exact:true})).toBeVisible();
    await this.page.getByRole("button",{name:"View options",exact:true}).hover();
    await expect(diff.getByRole("button",{name:"Add line comment",exact:true})).not.toBeVisible();
  }
  async editComment(original:string,replacement:string) {
    const card=this.page.getByText(original,{exact:true}).locator("..");
    await card.getByRole("button",{name:"Edit comment",exact:true}).click();
    await this.page.getByRole("textbox",{name:"Review comment"}).fill(replacement);
    await this.page.getByRole("textbox",{name:"Review comment"}).press("Control+Enter");
    await expect(this.page.getByText(replacement,{exact:true})).toBeVisible();
  }
  async shouldHaveComments(count:number) {
    await expect(this.page.getByText(count+" comments",{exact:true})).toBeVisible();
  }
  async sendComments() { await this.page.getByRole("button",{name:"Send comments",exact:true}).click(); }
  async shouldClearSubmittedComments() { await expect(this.page.getByRole("button",{name:"Send comments",exact:true})).toHaveCount(0); }
  async shouldShowCompactBatchOnce() {
    const batch=this.page.locator("[data-pi-user-message]").filter({hasText:"Handle the empty case."});
    await expect(batch).toHaveCount(1);
    await expect(batch.getByRole("heading")).toHaveText(["one.ts","two.ts"]);
    await expect(batch.locator("blockquote")).toHaveText(["Handle the empty case.","Keep validation."]);
    await expect(batch).toHaveText("one.ts Handle the empty case. two.ts Keep validation.");
    await expect(this.page.getByTestId("custom-message").filter({hasText:"Exact review anchors:"})).toHaveCount(0);
    await expect(batch.getByRole("button")).toHaveCount(0);
  }


  async prepareChanges() {
    const git = (...args:string[])=>execFileSync("git",["-C",this.projectPath,"-c","user.name=Test","-c","user.email=test@example.invalid",...args],{stdio:"pipe"});
    await writeFile(join(this.projectPath,".gitignore"),"*\n!.gitignore\n!one.ts\n!two.ts\n");
    await writeFile(join(this.projectPath,"one.ts"),Array.from({length:80},(_,i)=>"before "+i).join("\n")+"\n");
    await writeFile(join(this.projectPath,"two.ts"),"before\n");
    git("add","-A");git("commit","-m","Baseline viewer");git("branch","main");
    await writeFile(join(this.projectPath,"two.ts"),"committed\n");
    git("add","-A");git("commit","-m","Prepare viewer");
    await writeFile(join(this.projectPath,"one.ts"),Array.from({length:80},(_,i)=>"after "+i).join("\n")+"\n");
    await writeFile(join(this.projectPath,"two.ts"),"after\n");
  }
  async prepareMarkdownPreviewChanges() {
    const git=(...args:string[])=>execFileSync("git",["-C",this.projectPath,"-c","user.name=Test","-c","user.email=test@example.invalid",...args],{stdio:"pipe"});
    await writeFile(join(this.projectPath,".gitignore"),"*\n!.gitignore\n!docs/\n!docs/**\n");
    await mkdir(join(this.projectPath,"docs"),{recursive:true});
    // These unchanged blocks sit outside the diff hunk: Preview must load the whole document.
    const document=[
      "# Review workflow",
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
      ...Array.from({length:12},(_,index)=>"Unchanged review guidance "+index+".\n"),
    ].join("\n");
    const path=join(this.projectPath,"docs/review.md");
    await writeFile(path,document+"\nBefore revision: awaiting review.\n");
    git("add","-A");git("commit","-m","Baseline Markdown review");git("branch","main");
    await writeFile(path,document+"\nAfter revision: approved for release.\n");
  }
  async expandDocsGroup() {
    await this.showTree();
    const docs=this.page.getByRole("navigation",{name:"Changed files"}).getByRole("button",{name:"Docs",exact:true});
    await expect(docs).toHaveAttribute("aria-expanded","false");
    await docs.click();
    await expect(docs).toHaveAttribute("aria-expanded","true");
    await this.hideTree();
  }
  async shouldDefaultToMarkdownDiff(path:string) {
    const header=this.page.locator(`[data-diff-file=${JSON.stringify(path)}]`);
    await expect(header.getByRole("radio",{name:"Diff",exact:true})).toBeChecked();
    await expect(this.page.getByRole("region",{name:"Markdown preview for "+path,exact:true})).toHaveCount(0);
    await expect(this.diff(path).locator("[data-line]").filter({hasText:"After revision: approved for release."})).toBeVisible();
    await expect(this.diff(path).locator("[data-line]").filter({hasText:"# Review workflow"})).toHaveCount(0);
  }
  private async markdownControlsBox() {
    const refresh=await this.page.getByRole("button",{name:"Refresh changes",exact:true}).boundingBox();
    const mode=this.page.getByRole("radiogroup",{name:"Markdown view",exact:true});
    const header=await mode.locator("xpath=ancestor::header[1]").boundingBox();
    expect(header!.height).toBeLessThanOrEqual(40);
    return {refresh,view:await mode.boundingBox()};
  }
  async rememberMarkdownControls() {this.controls=await this.markdownControlsBox();}
  // Diff and Preview use separate surfaces; their controls should stay aligned.
  async shouldKeepMarkdownControls() {
    const now=await this.markdownControlsBox();
    for(const key of ["refresh","view"] as const) {
      const before=this.controls![key]!,after=now[key]!;
      expect(Math.abs(after.x-before.x)).toBeLessThanOrEqual(2);
      expect(Math.abs(after.y-before.y), `${key} y changed from ${before.y} to ${after.y}`).toBeLessThanOrEqual(2);
    }
  }
  async shouldShowIconOnlyViews(path:string) {
    const header=this.page.locator(`[data-diff-file=${JSON.stringify(path)}]`);
    await expect(header.locator(".tabler-icon-git-compare")).toBeVisible();
    await expect(header.locator(".tabler-icon-eye")).toBeVisible();
  }
  async shouldShowIconOnlyPreviewViews(path:string) {
    const preview=this.page.getByRole("region",{name:"Markdown preview for "+path,exact:true});
    await expect(preview.locator(".tabler-icon-git-compare")).toBeVisible();
    await expect(preview.locator(".tabler-icon-eye")).toBeVisible();
  }
  private viewOptions() {return this.page.getByRole("button",{name:"View options",exact:true});}
  private wrapOption() {return this.page.getByRole("menuitemcheckbox",{name:"Wrap long lines",exact:true});}
  async shouldDisableWrapInPreview() {
    await this.viewOptions().click();
    await expect(this.wrapOption()).toBeDisabled();
    await this.page.keyboard.press("Escape");
  }
  async shouldRestoreWrap() {
    await this.viewOptions().click();
    await expect(this.wrapOption()).toBeEnabled();
    await this.page.keyboard.press("Escape");
  }
  async selectMarkdownView(path:string,view:"Diff"|"Preview") {
    const diffHeader=this.page.locator(`[data-diff-file=${JSON.stringify(path)}]`);
    const preview=this.page.getByRole("region",{name:"Markdown preview for "+path,exact:true});
    const current=view==="Preview" ? diffHeader : preview;
    await expect(current).toContainText("review.md");
    await current.locator("label").filter({hasText:new RegExp("^"+view+"$")}).click();
    await expect((view==="Preview" ? preview : diffHeader).getByRole("radio",{name:view,exact:true})).toBeChecked();
  }
  async selectMarkdownRevision(path:string,revision:"Before"|"After") {
    const preview=this.page.getByRole("region",{name:"Markdown preview for "+path,exact:true});
    await preview.locator("label").filter({hasText:new RegExp("^"+revision+"$")}).click();
    await expect(preview.getByRole("radio",{name:revision,exact:true})).toBeChecked();
  }
  async shouldPreviewWholeMarkdownRevision(path:string,revision:"Before"|"After") {
    const preview=this.page.getByRole("region",{name:"Markdown preview for "+path,exact:true});
    await expect(preview).toBeVisible();
    await expect(preview.getByRole("radio",{name:revision,exact:true})).toBeChecked();
    await expect(preview.getByRole("heading",{name:"Review workflow",exact:true})).toBeVisible();
    const code=preview.locator("pre code").filter({hasText:"const reviewCount: number = 42;"});
    await expect(code).toBeVisible();
    const keyword=code.locator(".hljs-keyword").filter({hasText:/^const$/});
    await expect(keyword).toBeVisible();
    await expect.poll(()=>keyword.evaluate(element=>getComputedStyle(element).color!==getComputedStyle(element.parentElement!).color)).toBe(true);
    await expect(preview.getByRole("table")).toContainText("Maintainer");
    const diagram=preview.locator("svg").filter({hasText:"Approved"});
    await expect(diagram).toBeVisible();
    await expect(diagram).toContainText("Draft");
    await expect(diagram).toContainText("Review");
    await expect(preview).toContainText("Unchanged review guidance 11.");
    await expect(preview).toContainText(revision==="After" ? "After revision: approved for release." : "Before revision: awaiting review.");
    await expect(preview).not.toContainText(revision==="After" ? "Before revision: awaiting review." : "After revision: approved for release.");
  }
  async prepareExpandedReviewChanges() {
    await this.prepareChanges();
    // Keep the selected file taller than either viewport so resizing need not clamp its scroll offset.
    await appendFile(join(this.projectPath,"two.ts"),Array.from({length:80},(_,index)=>"review line "+index).join("\n")+"\n");
  }
  async prepareGroupedChanges() {
    await this.prepareChanges();
    await appendFile(join(this.projectPath,".gitignore"),"!src/\n!src/**\n!tests/\n!tests/**\n!docs/\n!docs/**\n!package.json\n");
    const paths = ["src/features/checkout/Checkout.tsx","src/features/checkout/__tests__/Checkout.test.tsx","src/styles/global.css","tests/e2e/checkout.spec.ts","docs/checkout.md","package.json"];
    for (const path of paths) {
      await mkdir(join(this.projectPath,path,".."),{recursive:true});
      await writeFile(join(this.projectPath,path),path.endsWith(".json") ? "{}\n" : "new content\n");
    }
  }
  async shouldGroupByKind() {
    await this.showTree();
    const nav = this.page.getByRole("navigation",{name:"Changed files"});
    await expect(nav.getByRole("button",{name:"Source",exact:true})).toHaveAttribute("aria-expanded","true");
    for (const name of ["Tests","Docs","Config"]) {
      await expect(nav.getByRole("button",{name,exact:true})).toHaveAttribute("aria-expanded","false");
      await nav.getByRole("button",{name,exact:true}).click();
    }
    await expect(nav.getByRole("button",{name:"Folder src/features/checkout",exact:true})).toBeVisible();
    await expect(nav.getByRole("button",{name:"src/styles/global.css",exact:true})).toBeVisible();
    await expect(nav.getByText("Files",{exact:true})).toHaveCount(0);
    await expect(nav.getByText("Checkout.tsx",{exact:true})).toHaveCSS("font-size","12px");
    await expect(nav.getByRole("button",{name:"Folder src/features/checkout",exact:true}).locator("span").first()).toHaveCSS("font-size","12px");
    await expect(nav.getByRole("button",{name:"Source",exact:true}).locator("strong")).toHaveCSS("font-size","11px");
    const countColumns=async(name:string)=>{
      const counts=nav.getByRole("button",{name,exact:true}).locator('[aria-label$="lines deleted"] > span');
      await expect(counts).toHaveCount(2);
      return counts.evaluateAll(spans=>spans.map(span=>span.getBoundingClientRect().right));
    };
    expect(await countColumns("src/styles/global.css")).toEqual(await countColumns("Source"));
    const paths = await nav.locator("[aria-pressed]").evaluateAll(buttons=>buttons.map(button=>button.getAttribute("aria-label")));
    expect(paths).toHaveLength(9);
    await this.hideTree();
    for (const path of paths) {
      await this.chooseFile(path!);
      await expect(this.page.getByRole("region",{name:"Diff for "+path,exact:true})).toBeVisible();
      const rendered=await this.page.getByRole("region",{name:"All file diffs"}).locator("[data-diff-file]").evaluateAll(sections=>sections.map(section=>section.getAttribute("data-diff-file")));
      const positions=rendered.map(path=>paths.indexOf(path));
      expect(positions).toEqual([...positions].sort((a,b)=>a-b));
    }
    await this.chooseFile(paths[0]!);
  }
  async shouldSwitchOrganizationWithoutLosingReview() {
    await this.showTree();
    await this.page.getByRole("tabpanel",{name:"Changes",exact:true}).locator("label").filter({hasText:/^Folders$/}).click();
    await expect(this.page.getByRole("navigation",{name:"Changed files"}).getByRole("button",{name:"Source",exact:true})).toHaveCount(0);
    await this.hideTree();
    await this.shouldKeepSelected("two.ts");
    await this.shouldHaveCommentDraft("Organization draft");
    await this.showTree();
    await this.page.getByRole("tabpanel",{name:"Changes",exact:true}).locator("label").filter({hasText:/^Categories$/}).click();
    await this.hideTree();
    await this.shouldKeepSelected("two.ts");
    await this.shouldHaveCommentDraft("Organization draft");

    await this.close();
    await this.open();
    await this.showTree();
    await expect(this.page.getByRole("radio",{name:"Categories",exact:true})).toBeChecked();
    await this.hideTree();
  }
  async collapseSourceGroup() {
    await this.showTree();
    await this.page.getByRole("navigation",{name:"Changed files"}).getByRole("button",{name:"Source",exact:true}).click();
  }
  async shouldCollapseNavigationOnly() {
    await this.showTree();
    const nav = this.page.getByRole("navigation",{name:"Changed files"});
    await expect(nav.getByRole("button",{name:"src/features/checkout/Checkout.tsx",exact:true})).toHaveCount(0);
    await expect(this.page.getByRole("region",{name:"Diff for src/features/checkout/Checkout.tsx",exact:true})).toHaveCount(1);
    await expect(this.page.getByText("9 files changed",{exact:true})).toBeVisible();
    await expect(nav.getByRole("button",{name:"src/features/checkout/__tests__/Checkout.test.tsx",exact:true})).toBeVisible();
    await this.hideTree();
  }
  async filterFiles(query:string) {
    await this.showTree();
    await this.page.getByRole("textbox",{name:"Filter files by path"}).fill(query);
    await this.hideTree();
  }
  async shouldShowFilteredCheckoutChanges() {
    const stream = this.page.getByRole("region",{name:"All file diffs"});
    await expect(stream.locator("[data-diff-file]")).toHaveCount(4);
    await expect(this.page.getByText("4 files changed",{exact:true})).toBeVisible();
    await expect(this.page.getByRole("button",{name:"src/styles/global.css",exact:true})).toHaveCount(0);
    await expect(this.page.getByRole("region",{name:"Diff for src/styles/global.css",exact:true})).toHaveCount(0);
  }
  async shouldKeepUnmatchedFilterUsable() {
    await this.showTree();
    await expect(this.page.getByRole("textbox",{name:"Filter files by path"})).toBeVisible();
    await expect(this.page.getByRole("status")).toHaveText("No matching diffs");
    await expect(this.page.getByText("0 files changed",{exact:true})).toBeVisible();
    await this.hideTree();
  }
  async shouldRestoreAllGroupedChanges() {
    await this.showTree();
    await expect(this.page.getByText("9 files changed",{exact:true})).toBeVisible();
    const nav=this.page.getByRole("navigation",{name:"Changed files"});
    const source=nav.getByRole("button",{name:"Source",exact:true});
    if (await source.getAttribute("aria-expanded")==="false") await source.click();
    await expect(nav.locator("[aria-pressed]")).toHaveCount(9);
    await this.chooseFile("src/features/checkout/Checkout.tsx");
    await expect(this.diff("src/features/checkout/Checkout.tsx").locator("[data-line]").first()).toHaveText("new content");
  }
  async prepareLongAndDeletedChanges() {
    await this.prepareChanges();
    await writeFile(join(this.projectPath,"deleted.ts"),"deleted content\n");
    execFileSync("git",["-C",this.projectPath,"add","-f","deleted.ts"]);
    execFileSync("git",["-C",this.projectPath,"-c","user.name=Test","-c","user.email=test@example.invalid","commit","-m","Track deleted fixture"],{stdio:"pipe"});
    execFileSync("git",["-C",this.projectPath,"branch","-f","main","HEAD"],{stdio:"pipe"});
    await unlink(join(this.projectPath,"deleted.ts"));
    await appendFile(join(this.projectPath,"one.ts"),"const longValue = \""+"x".repeat(400)+"\";\n"+'const html = "<script>window.diffInjected=true</script>";\n');
  }
  async prepareManyChanges() {
    await this.prepareChanges();
    await appendFile(join(this.projectPath,".gitignore"),"!perf-*.ts\n!zz-generated.ts\n");
    await Promise.all(Array.from({length:24},(_,index)=>writeFile(
      join(this.projectPath,"perf-"+String(index).padStart(2,"0")+".ts"),
      Array.from({length:60},(_,line)=>'export const value'+line+' = "example";').join("\n")+"\n",
    )));
    await writeFile(join(this.projectPath,"zz-generated.ts"),Array.from({length:2200},(_,line)=>"export const generated"+line+" = "+line+";").join("\n")+"\n");
  }
  async shouldResizeFullTree() {
    await this.page.setViewportSize({width:1280,height:500});
    const nav=this.page.getByRole("navigation",{name:"Changed files"});
    await expect(nav.getByRole("button",{name:"perf-23.ts",exact:true})).toBeVisible();
    await expect.poll(()=>nav.evaluate(element=>element.scrollHeight-element.clientHeight)).toBeGreaterThan(0);
    const divider=this.page.getByRole("separator",{name:"Resize file tree",exact:true});
    await expect(divider).toBeVisible();
    const id=await divider.getAttribute("aria-controls");
    const sidebar=this.page.locator(`[id=${JSON.stringify(id)}]`);
    const panel=(await sidebar.boundingBox())!;
    const rail=(await divider.boundingBox())!;
    expect(rail.height).toBeCloseTo(panel.height);
    const x=rail.x-3;
    const y=rail.y+rail.height*0.8;

    await this.page.mouse.move(x,y);
    await this.page.mouse.down();
    await this.page.mouse.move(x+80,y,{steps:5});
    await this.page.mouse.up();

    await expect.poll(async()=>(await sidebar.boundingBox())?.width).toBeGreaterThan(panel.width+50);
    const resized=(await sidebar.boundingBox())!.width;
    await divider.press("ArrowLeft");
    await expect.poll(async()=>(await sidebar.boundingBox())?.width).toBe(resized-8);

    await divider.press("Home");
    await expect(divider).toHaveAttribute("aria-valuenow","280");
    await divider.press("End");
    await expect(divider).toHaveAttribute("aria-valuenow",(await divider.getAttribute("aria-valuemax"))!);
    await expect.poll(async()=>Math.round((await sidebar.boundingBox())!.width)).toBe(Number(await divider.getAttribute("aria-valuemax")));
  }
  async shouldHideTreeWithoutLosingFilter() {
    const browser=this.page.getByRole("group",{name:"File browser",exact:true});
    const nav=this.page.getByRole("navigation",{name:"Changed files",exact:true});
    const divider=this.page.getByRole("separator",{name:"Resize file tree",exact:true});
    const stream=this.page.getByRole("region",{name:"All file diffs",exact:true});
    const filter=this.page.getByRole("textbox",{name:"Filter files by path"});
    await filter.fill("perf-00");
    await this.chooseFile("perf-00.ts");
    const width=await divider.getAttribute("aria-valuenow");
    const toolbar=this.page.getByRole("group",{name:"Changes toolbar",exact:true});
    const leading=this.page.getByRole("group",{name:"Changes navigation controls",exact:true});
    const hide=leading.getByRole("button",{name:"Hide file tree",exact:true});
    await expect(hide.locator(".tabler-icon-list-tree")).toBeVisible();
    const slot=(await hide.boundingBox())!;
    const refresh=(await toolbar.getByRole("button",{name:"Refresh changes",exact:true}).boundingBox())!;
    const panel=(await this.page.getByRole("complementary",{name:"Side panel",exact:true}).boundingBox())!;
    expect(slot.x-panel.x).toBeLessThan(8);
    expect(slot.x+slot.width).toBeLessThan(refresh.x);
    expect(slot.height).toBe(refresh.height);
    await expect(browser.getByRole("button",{name:"Hide file tree",exact:true})).toHaveCount(0);

    await hide.click();

    await expect(nav).toBeHidden();
    await expect(divider).toBeHidden();
    await expect(this.page.getByText("Filter: perf-00",{exact:true})).toBeVisible();
    await expect(this.diff("perf-00.ts")).toBeVisible();
    await expect(this.diff("one.ts")).toHaveCount(0);
    expect((await stream.boundingBox())!.width).toBeCloseTo((await browser.boundingBox())!.width);

    const show=leading.getByRole("button",{name:"Show file tree",exact:true});
    expect(await show.boundingBox()).toEqual(slot);
    await show.click();

    await expect(divider).toHaveAttribute("aria-valuenow",width!);
    await expect(filter).toHaveValue("perf-00");
    await this.shouldKeepSelected("perf-00.ts");

    await hide.click();
    await this.page.getByRole("button",{name:"Clear file filter",exact:true}).click();

    await expect(this.page.getByText("Filter: perf-00",{exact:true})).toBeHidden();
    await expect(nav).toBeHidden();
    await this.page.getByRole("button",{name:"Show file tree",exact:true}).click();
    await expect(filter).toHaveValue("");
  }
  async shouldDeferOffscreenHighlighting() {
    await this.showTree();
    await expect(this.page.getByRole("navigation",{name:"Changed files"}).getByRole("button",{name:"perf-23.ts",exact:true})).toBeVisible();
    await expect(this.diff("perf-23.ts").locator("[data-line]")).toHaveCount(0);
    const nav=this.page.getByRole("navigation",{name:"Changed files"});
    await expect(nav).toHaveCSS("scrollbar-width","none");
    await nav.focus();
    await nav.press("End");
    await expect.poll(()=>nav.evaluate(element=>element.scrollTop)).toBeGreaterThan(0);
    await nav.press("Home");
    await this.hideTree();
  }
  async shouldHighlightSelectedFile() {
    const keyword=this.diff("perf-00.ts").locator('[data-line] span').filter({hasText:/^export$/}).first();
    await expect(keyword).toBeVisible();
    await expect.poll(()=>keyword.evaluate(element=>getComputedStyle(element).color!==getComputedStyle(element.parentElement!).color)).toBe(true);
  }
  async shouldKeepGeneratedFileReadable() {
    const generated=this.diff("zz-generated.ts");
    await expect(generated.locator("[data-line]").first()).toContainText("generated0");
    expect(await generated.locator("[data-line]").count()).toBeLessThan(300);
    await this.stream().evaluate(element=>{element.scrollTop=element.scrollHeight;});
    await expect(generated.locator("[data-line]").last()).toContainText("generated2199");
    const composer=this.page.getByRole("textbox",{name:"Message Pi",exact:true});
    const start=Date.now();
    await composer.fill("Responsive with large changes");
    await expect(composer).toHaveValue("Responsive with large changes");
    expect(Date.now()-start).toBeLessThan(1500);
  }
  async shouldScrollLargeDiffSmoothly() {
    const stream = this.stream();
    const stats = await stream.evaluate(async element=>{
      const frames:number[] = [];
      const start = element.scrollTop;
      let previous = performance.now();
      for (let index=0;index<40;index++) {
        await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
        const now = performance.now();
        frames.push(now-previous);
        previous = now;
        element.scrollTop = start+index*120;
      }
      return {worst:Math.max(...frames),slow:frames.filter(time=>time>100).length};
    });
    console.log("Large diff scroll frames:",JSON.stringify(stats));
    expect(stats.worst).toBeLessThan(500);
    expect(stats.slow).toBeLessThan(4);
  }
  async shouldPlaceToggleLast() {
    const header = this.page.getByRole("banner");
    const toggle = header.getByRole("button", { name: "Toggle side panel" });
    await expect(toggle).toBeVisible();
    await expect(header.getByRole("button", { name: "New session", exact: true })).toHaveCount(0);
    const buttons = header.getByRole("button");
    await expect(buttons.last()).toHaveAttribute("aria-label", "Toggle side panel");
    const boxes = await buttons.evaluateAll(elements => elements.map(element => {
      const box = element.getBoundingClientRect();
      return { left: box.left, right: box.right };
    }));
    for (let index = 1; index < boxes.length; index++)
      expect(boxes[index]!.left).toBeGreaterThanOrEqual(boxes[index - 1]!.right);
  }
  async shouldWrapLongLines() {
    await this.chooseFile("one.ts");
    const code=await this.revealEndLine("one.ts","const longValue");
    await expect(code).toHaveCSS("white-space","pre-wrap");
    expect(await code.evaluate(element=>element.getBoundingClientRect().height)).toBeGreaterThan(24);
    expect(await code.evaluate(element=>element.scrollWidth<=element.clientWidth+1)).toBe(true);
    await this.viewOptions().click();
    await expect(this.wrapOption()).toHaveAttribute("aria-checked","true");
    await this.page.keyboard.press("Escape");
  }
  async shouldHighlightSyntax() {
    const code=this.diff("one.ts").locator("[data-line]").filter({hasText:"const longValue"});
    const keyword=code.locator("span").filter({hasText:/^const$/});
    await expect(keyword).toHaveText("const");
    await expect.poll(()=>keyword.evaluate(element=>getComputedStyle(element).color!==getComputedStyle(element.parentElement!).color)).toBe(true);
    await expect(code).toHaveText('const longValue = "'+"x".repeat(400)+'";');
  }
  async toggleWrapping() {
    await this.viewOptions().click();
    await this.wrapOption().click();
  }
  async shouldScrollWithConsistentBackgrounds() {
    const diff=this.diff("one.ts");
    const code=diff.locator("[data-line]").filter({hasText:"const longValue"});
    await expect(code).toHaveCSS("white-space","pre");
    const columns=diff.locator("[data-code]").first();
    await expect.poll(()=>columns.evaluate(element=>element.scrollWidth>element.clientWidth)).toBe(true);
    await columns.evaluate(element=>{element.scrollLeft=100;});
    const gutter=diff.locator("[data-gutter]").first();
    const before=await gutter.boundingBox();
    await columns.evaluate(element=>{element.scrollLeft=200;});
    const after=await gutter.boundingBox();
    expect(before).not.toBeNull();expect(after).not.toBeNull();
    expect(after!.x).toBeCloseTo(before!.x,0);
    const background=await code.evaluate(element=>getComputedStyle(element).backgroundColor);
    expect(background).not.toBe("rgba(0, 0, 0, 0)");
    const row=diff.locator('[data-column-number][data-line-type="change-addition"]').last();
    await expect(row).toHaveCSS("background-color",background);
  }
  async shouldCollapseDeletedFile() {
    await this.chooseFile("deleted.ts");
    const diff=this.diff("deleted.ts");
    await expect(diff.getByText("deleted content",{exact:true})).toHaveCount(0);
    await expect(diff.getByRole("button",{name:"Expand deleted.ts"})).toHaveAttribute("aria-expanded","false");
  }
  async expandDeletedFileWithKeyboard() {
    const heading=this.page.getByRole("button",{name:"Expand deleted.ts"});
    await heading.focus();await heading.press("Enter");
    await expect(this.diff("deleted.ts").locator("[data-line]").filter({hasText:"deleted content"})).toBeVisible();
  }
  async shouldUseCompactDiffLabels() {
    await expect(this.diff("one.ts").getByRole("button",{name:"Collapse one.ts",exact:true}).getByText("one.ts",{exact:true})).toHaveCSS("font-size","12px");
  }
  async shouldUseSquareDiffHeaderCorners() {
    const diff=this.diff("one.ts");
    const header=diff.locator("[data-diff-file] > header");
    for (const corner of ["border-top-left-radius","border-top-right-radius"]) {
      await expect(header).toHaveCSS(corner,"0px");
      await expect(diff).toHaveCSS(corner,"0px");
    }
  }
  async shouldHaveNoTooltips() {
    const panel = this.page.getByRole("complementary",{name:"Side panel"});
    await expect(panel.locator("[title]")).toHaveCount(0);
    await expect(panel.getByRole("tooltip")).toHaveCount(0);
  }
  async shouldRenderHtmlSafely() {
    await this.chooseFile("one.ts");
    const line=await this.revealEndLine("one.ts","window.diffInjected=true");
    await expect(line).toContainText("<script>window.diffInjected=true</script>");
    expect(await this.page.evaluate(()=>Object.hasOwn(window,"diffInjected"))).toBe(false);
  }
  async open() {
    await this.page.getByRole("button",{name:"Toggle side panel"}).click();
    await this.page.getByRole("tab",{name:"Changes",exact:true}).click();
  }
  async close() { await this.page.getByRole("button",{name:"Toggle side panel"}).click(); }
  async chooseFile(path:string) {
    await this.showTree();
    await this.page.getByRole("navigation",{name:"Changed files"}).getByRole("button",{name:path,exact:true}).click();
    await this.hideTree();
  }
  async shouldShowEveryDiff() {
    await this.showTree();
    await expect(this.page.getByRole("navigation",{name:"Changed files"}).getByRole("button",{name:"one.ts",exact:true})).toBeVisible();
    await expect(this.page.getByRole("navigation",{name:"Changed files"}).getByRole("button",{name:"two.ts",exact:true})).toBeVisible();
    await expect(this.diff("one.ts").locator("[data-line]").first()).toBeVisible();
    await expect(this.page.getByText("2 files changed",{exact:true})).toBeVisible();
    await this.hideTree();
  }
  async shouldScrollDiffWithoutScrollingChat() {
    const stream=this.stream();
    await stream.hover();
    const before=await this.page.evaluate(()=>window.scrollY);
    await this.page.mouse.wheel(0,500);
    await expect.poll(()=>stream.evaluate(element=>element.scrollTop)).toBeGreaterThan(0);
    expect(await this.page.evaluate(()=>window.scrollY)).toBe(before);
  }
  async shouldKeepSelected(path:string) {
    await this.showTree();
    await expect(this.page.getByRole("navigation",{name:"Changed files"}).getByRole("button",{name:path,exact:true})).toHaveAttribute("aria-pressed","true");
    await this.hideTree();
  }
  async shouldLeaveChatUsable() {
    const composer = this.page.getByRole("textbox",{name:"Message Pi",exact:true});
    await composer.fill("Draft beside changes");
    await expect(composer).toHaveValue("Draft beside changes");
    const mainBox = await this.page.getByRole("main").boundingBox();
    const composerBox = await composer.boundingBox();
    const panelBox = await this.page.getByRole("complementary",{name:"Side panel"}).boundingBox();
    expect(mainBox).not.toBeNull();expect(composerBox).not.toBeNull();expect(panelBox).not.toBeNull();
    expect(mainBox!.x+mainBox!.width).toBeLessThanOrEqual(panelBox!.x+1);
    expect(composerBox!.x+composerBox!.width).toBeLessThanOrEqual(panelBox!.x+1);
    await expect(this.page.getByRole("dialog")).toHaveCount(0);
  }
  async selectBranchMode() {
    await this.page.getByRole("button",{name:"Comparison mode",exact:true}).click();
    await this.page.getByRole("menuitem",{name:"Branch",exact:true}).click();
  }
  async shouldDefaultToMain() {
    const picker = this.page.getByRole("button",{name:"Comparison branch",exact:true});
    await expect(picker).toHaveText("Againstmain");
    await picker.click();
    await expect(this.page.getByRole("option",{name:"main",exact:true})).toBeVisible();
    await expect(this.page.getByRole("option",{name:"feature",exact:true})).toHaveCount(0);
    await expect(this.page.getByRole("textbox",{name:"Search all branches",exact:true})).toHaveCount(0);
    await picker.press("Escape");
  }
  async selectCommitMode() {
    await this.page.getByRole("button",{name:"Comparison mode",exact:true}).click();
    await this.page.getByRole("menuitem",{name:"Commit",exact:true}).click();
  }
  async shouldShowLatestCommit() {
    await expect(this.page.getByRole("button",{name:"Comparison commit",exact:true})).toHaveText("Prepare viewer");
    const diff=this.diff("two.ts");
    await expect(diff.locator("[data-line]").filter({hasText:/^before\s*$/})).toBeVisible();
    await expect(diff.locator("[data-line]").filter({hasText:/^committed\s*$/})).toBeVisible();
    await expect(diff.locator("[data-line]").filter({hasText:/^after\s*$/})).toHaveCount(0);
  }
  async shouldShowInitialCommit() {
    await this.chooseFile("two.ts");
    const diff=this.diff("two.ts");
    await expect(diff.locator("[data-line]").filter({hasText:/^before\s*$/})).toBeVisible();
    await expect(diff.locator("[data-line]").filter({hasText:/^after\s*$/})).toHaveCount(0);
  }
  async chooseBranch(name:string) {
    await this.selectBranchMode();
    await this.page.getByRole("button",{name:"Comparison branch",exact:true}).click();
    await this.page.getByRole("button",{name:"Search all branches…",exact:true}).click();
    await this.page.getByRole("textbox",{name:"Search all branches",exact:true}).fill(name);
    await this.page.getByRole("option",{name,exact:true}).click();
  }
  async chooseCommit(subject:string) {
    await this.page.getByRole("button",{name:"Comparison commit",exact:true}).click();
    await expect(this.page.getByRole("option",{name:subject,exact:true})).toBeVisible();
    await this.page.getByRole("option",{name:subject,exact:true}).click();
    await expect(this.page.getByRole("button",{name:"Comparison commit",exact:true})).toHaveText(subject);
  }
  async shouldShowBeforeAndAfter() {
    const diff=this.diff("two.ts");
    await expect(diff.locator("[data-line]").filter({hasText:/^before\s*$/})).toBeVisible();
    await expect(diff.locator("[data-line]").filter({hasText:/^after\s*$/})).toBeVisible();
  }
  async shouldRememberCommit(subject:string) {
    await expect(this.page.getByRole("button",{name:"Comparison mode",exact:true})).toHaveText("Commit");
    await expect(this.page.getByRole("button",{name:"Comparison commit",exact:true})).toHaveText(subject);
  }
  async preparePickerChoices() {
    await this.prepareChanges();
    const git = (...args:string[])=>execFileSync("git",["-C",this.projectPath,"-c","user.name=Test","-c","user.email=test@example.invalid",...args],{stdio:"pipe"});
    git("branch","unrelated","main");
    for (let index=1;index<=6;index++) git("commit","--allow-empty","-m","Recent change "+index);
    git("branch","parent","HEAD~2");
  }
  async shouldSearchBranchesWithKeyboard() {
    const trigger = this.page.getByRole("button",{name:"Comparison branch",exact:true});
    await expect(trigger).toHaveText("Againstmain");
    await trigger.click();
    await expect(this.page.getByRole("option",{name:"parent",exact:true})).toBeVisible();
    await expect(this.page.getByRole("option",{name:"unrelated",exact:true})).toHaveCount(0);
    await this.page.getByRole("button",{name:"Search all branches…",exact:true}).click();
    const search = this.page.getByRole("textbox",{name:"Search all branches",exact:true});
    await expect(search).toBeFocused();
    await search.fill("no-such-branch");
    await expect(this.page.getByText("No matching branches",{exact:true})).toBeVisible();
    await expect(trigger).toHaveText("Againstmain");
    await this.page.getByRole("button",{name:"Back to suggestions",exact:true}).click();
    await expect(search).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await this.page.getByRole("button",{name:"Search all branches…",exact:true}).click();
    await search.fill("unrelated");
    await search.press("ArrowDown");
    await search.press("Enter");
    await expect(trigger).toHaveText("Againstunrelated");
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(this.page.getByRole("option",{name:"unrelated",exact:true})).toBeVisible();
    await trigger.press("Escape");
    await expect(this.page.getByRole("option",{name:"unrelated",exact:true})).toBeHidden();
  }
  async shouldOfferOnlyFiveRecentCommits() {
    const trigger = this.page.getByRole("button",{name:"Comparison commit",exact:true});
    await expect(trigger).toHaveText("Recent change 6");
    await trigger.click();
    await expect(this.page.getByRole("option")).toHaveCount(5);
    await expect(this.page.getByRole("option",{name:"Recent change 2",exact:true})).toBeVisible();
    await expect(this.page.getByRole("option",{name:"Recent change 1",exact:true})).toHaveCount(0);
    await expect(this.page.getByRole("textbox",{name:/Search.*commits/})).toHaveCount(0);
    await expect(this.page.getByRole("button",{name:"Older",exact:true})).toHaveCount(0);
    await trigger.press("ArrowDown");
    await trigger.press("Enter");
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveText("Recent change 6");
  }
  async useCompactViewport() { await this.page.setViewportSize({width:1000,height:900}); }
  async shouldShowFullWidthView() {
    const panel = this.page.getByRole("complementary",{name:"Side panel"});
    await expect(panel).toHaveAttribute("data-stacked","true");
    await expect(panel).toHaveCSS("position","fixed");
    await expect(this.page.getByRole("dialog")).toHaveCount(0);
    await expect(this.page.getByRole("textbox",{name:"Message Pi",exact:true})).toHaveCount(0);
    const box = await panel.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeCloseTo(this.page.viewportSize()!.height, 0);
  }
  async shouldUseResponsiveNavigation() {
    await this.page.setViewportSize({width:1400,height:900});
    const nav=this.page.getByRole("navigation",{name:"Changed files"});
    const panel=this.page.getByRole("complementary",{name:"Side panel"});
    const content=this.page.getByRole("region",{name:"All file diffs"});
    // The panel and diff content can settle on different frames after a viewport change.
    const shouldFillPanel = () => expect.poll(async () => {
      const [contentBox, panelBox] = await Promise.all([content.boundingBox(), panel.boundingBox()]);
      return contentBox && panelBox ? panelBox.width - contentBox.width : Infinity;
    }).toBeLessThan(4);
    await expect(panel).toHaveAttribute("data-stacked","false");
    expect((await panel.boundingBox())!.width).toBeLessThan(760);
    await expect(this.page.getByRole("separator",{name:"Resize file tree",exact:true})).toBeHidden();
    await expect(nav).toBeHidden();
    await shouldFillPanel();

    await this.chooseFile("two.ts");

    await expect(nav).toBeHidden();
    await expect(this.diff("two.ts").locator("[data-line]").first()).toBeVisible();
    await this.showTree();
    await this.page.getByRole("textbox",{name:"Filter files by path"}).press("Escape");
    await expect(nav).toBeHidden();
    await expect(this.page.getByRole("button",{name:"Show file tree",exact:true})).toBeFocused();
    await this.page.setViewportSize({width:820,height:900});
    await expect(nav).toBeHidden();
    await shouldFillPanel();

    await this.page.setViewportSize({width:2000,height:1000});

    await expect(nav).toBeVisible();
    await expect(this.page.getByRole("button",{name:"Hide file tree",exact:true})).toBeVisible();
    await expect(nav.getByRole("button",{name:"two.ts",exact:true})).toHaveAttribute("aria-current","page");
    const width=(await panel.boundingBox())!.width;
    expect(width).toBeGreaterThan(760);
    expect(width).toBeLessThanOrEqual(1100);
    await expect(nav.locator("[data-change-volume]").first()).toBeHidden();
    await expect(nav.getByRole("button",{name:"two.ts",exact:true}).getByText("+1",{exact:true})).toBeVisible();

    await this.page.getByRole("button",{name:"Hide file tree",exact:true}).click();
    await this.page.setViewportSize({width:820,height:900});
    await this.showTree();
    await this.hideTree();
    await this.page.setViewportSize({width:2000,height:1000});

    await expect(nav).toBeHidden();
    await this.showTree();
    await expect(nav.getByRole("button",{name:"two.ts",exact:true})).toHaveAttribute("aria-current","page");
    await this.page.getByRole("button",{name:"Expand side panel",exact:true}).click();

    expect((await panel.boundingBox())!.width).toBeGreaterThan(1100);
    await expect(nav.locator("[data-change-volume]").first()).toBeVisible();
    await expect(nav.getByRole("button",{name:"two.ts",exact:true})).toHaveAttribute("aria-current","page");
  }
  async shouldShowFilePanelsAndHotspots() {
    await this.showTree();
    const nav=this.page.getByRole("navigation",{name:"Changed files"});
    const source=nav.getByRole("button",{name:"Source",exact:true});
    await expect(source.getByText("+81",{exact:true})).toBeVisible();
    await expect(source.getByText("−81",{exact:true})).toBeVisible();
    await expect(nav.getByRole("button",{name:"one.ts",exact:true}).getByText("+80",{exact:true})).toBeVisible();
    await this.hideTree();
    await expect(this.page.getByRole("button",{name:/^Comment on /})).toHaveCount(0);
    const first=this.diff("one.ts");
    await expect(first).toHaveCSS("outline-style","solid");
    await expect(first).toHaveCSS("border-radius","0px 0px 6px 6px");
    await this.stream().evaluate(element=>{element.scrollTop=element.scrollHeight;});
    const second=this.diff("two.ts");
    await expect(second).toBeVisible();
    const firstBox=await first.boundingBox();
    const secondBox=await second.boundingBox();
    if(firstBox && secondBox) expect(secondBox.y-(firstBox.y+firstBox.height)).toBeCloseTo(20,0);
    await expect(second.getByText("+1",{exact:true})).toBeVisible();
    await expect(second.getByText("−1",{exact:true})).toBeVisible();
  }
  async shouldBeAvailableAndClosed() {
    await expect(this.page.getByRole("button",{name:"Toggle side panel"})).toHaveAttribute("aria-expanded","false");
    await this.shouldBeClosed();
  }
  async shouldBeClosed() { await expect(this.page.getByRole("complementary",{name:"Side panel"})).toHaveCount(0); }
}
