// @vitest-environment jsdom
import { useEffect, type ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CodeViewProps } from "@pierre/diffs/react";
import type { ReviewComment } from "../../../domain/review.js";
import type { ChangedFile } from "../../../contract.js";
import { TestDiffStream as DiffStream } from "./TestDiffStream.js";
import type { LoadDocument } from "../DocumentPreview.js";

const {mounts}=vi.hoisted(()=>({mounts:vi.fn()}));
vi.mock("@pierre/diffs/react",()=>({
  WorkerPoolContextProvider:({children}:{children:ReactNode})=>children,
  CodeView:(props:CodeViewProps<ReviewComment,undefined>)=>{
    useEffect(()=>{mounts();},[]);
    return <div data-testid="code-view">{props.items?.map(item=><div key={item.id}>{props.renderCustomHeader?.(item)}</div>)}</div>;
  },
}));
vi.mock("@manuelselch/pi-code-review/markdown",()=>({MarkdownPreview:({content}:{content:string})=><article>{content}</article>}));
const files:ChangedFile[]=["review.md","second.md","main.ts"].map(path=>({path,status:"M",patch:"@@ -1 +1 @@\n-before\n+after\n",binary:false,added:1,removed:1}));

class MarkdownStreamDriver {
  readonly load:LoadDocument=vi.fn(async(path,side)=>({content:`${path}: complete ${side}`}));
  private renderer?:HTMLElement;
  open() {render(<MantineProvider><DiffStream files={files} organization="folders" onOrganizationChange={vi.fn()} loadDocument={this.load}/></MantineProvider>);this.renderer=screen.getByTestId("code-view");}
  preview(path:string) {
    const header=document.querySelector(`[data-diff-file="${path}"]`)! as HTMLElement;
    fireEvent.click(within(header).getByRole("radio",{name:"Preview"}));
  }
  async shouldShow(path:string) {await waitFor(()=>expect(screen.getByRole("article").textContent).toBe(`${path}: complete after`));}
  shouldHideDiffAccessibly() {expect(screen.queryByRole("region",{name:"All file diffs"})).toBeNull();expect(document.querySelector('[aria-label="All file diffs"]')?.hasAttribute("inert")).toBe(true);}
  returnToDiff() {fireEvent.click(screen.getByRole("radio",{name:"Diff"}));}
  shouldPreserveRenderer() {expect(screen.getByTestId("code-view")).toBe(this.renderer);expect(mounts).toHaveBeenCalledOnce();}
  shouldShowDiff() {expect(screen.getByRole("region",{name:"All file diffs"})).toBeTruthy();}
  choose(path:string) {this.showNavigation();fireEvent.click(screen.getByRole("button",{name:path}));}
  shouldNotLoadDocuments() {expect(this.load).not.toHaveBeenCalled();}
  filter(path:string) {this.showNavigation();fireEvent.change(screen.getByRole("textbox",{name:"Filter files by path"}),{target:{value:path}});}
  private showNavigation() {
    const toggle=screen.queryByRole("button",{name:"Show file tree"});
    if(toggle) fireEvent.click(toggle);
  }
  shouldShowNoMatches() {expect(screen.getByText("No matching diffs")).toBeTruthy();}
}
let app:MarkdownStreamDriver;
beforeEach(()=>{mounts.mockClear();app=new MarkdownStreamDriver();});
afterEach(cleanup);

it("loads preview only on request and keeps the continuous diff mounted",async()=>{
  app.open();
  app.shouldNotLoadDocuments();

  app.preview("review.md");

  await app.shouldShow("review.md");
  app.shouldHideDiffAccessibly();
  app.returnToDiff();
  app.shouldShowDiff();
  app.shouldPreserveRenderer();
});
it("switches Markdown documents in Preview and returns to Diff for source files",async()=>{
  app.open();
  app.preview("review.md");
  await app.shouldShow("review.md");

  app.choose("second.md");

  await app.shouldShow("second.md");
  app.choose("main.ts");
  app.shouldShowDiff();
  app.shouldPreserveRenderer();
});
it("keeps unmatched path filtering usable in Preview",async()=>{
  app.open();
  app.preview("review.md");
  await app.shouldShow("review.md");

  app.filter("no-match");

  app.shouldShowNoMatches();
  app.filter("");
  await app.shouldShow("review.md");
});
