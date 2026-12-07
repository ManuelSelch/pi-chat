// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ChangedFile } from "../../../contract.js";
import { DocumentPreviewContainer } from "../DocumentPreviewContainer.js";
import type { DocumentSide, LoadDocument } from "../DocumentPreview.js";

vi.mock("@manuelselch/pi-code-review/markdown",()=>({MarkdownPreview:({content}:{content:string})=><article>{content}</article>}));
const file:ChangedFile={path:"docs/review.md",status:"M",patch:"patch",binary:false,added:1,removed:1};

class PreviewDriver {
  readonly requests:{path:string;side:DocumentSide;signal:AbortSignal}[]=[];
  readonly back=vi.fn();
  private content:Record<DocumentSide,string|null>={before:"Complete before document",after:"Complete after document"};
  private failure=false;
  private pending=false;
  private finish?:(value:{content:string|null})=>void;
  private view?:ReturnType<typeof render>;
  readonly load:LoadDocument=vi.fn<LoadDocument>((path,side,signal)=>{
    this.requests.push({path,side,signal});
    if(this.pending) {this.pending=false;return new Promise<{content:string|null}>(resolve=>{this.finish=resolve;});}
    if(this.failure) return Promise.reject(new Error("Preview unavailable"));
    return Promise.resolve({content:this.content[side]});
  });
  open() {this.view=render(<MantineProvider><DocumentPreviewContainer file={file} loadDocument={this.load} onDiff={this.back}/></MantineProvider>);}
  private revision(side:DocumentSide) {return screen.getByRole("radio",{name:side==="before" ? "Before" : "After"});}
  async choose(side:DocumentSide) {fireEvent.click(this.revision(side));}
  async shouldShow(content:string) {await waitFor(()=>expect(screen.getByRole("article").textContent).toBe(content));}
  async shouldRequest(side:DocumentSide) {await waitFor(()=>expect(this.requests.at(-1)).toMatchObject({path:file.path,side}));}
  shouldShowCommentGuidance() {expect(screen.getByText("Add comments in Diff")).toBeTruthy();}
  missing(side:DocumentSide) {this.content[side]=null;}
  async shouldShowMissingAfter() {await waitFor(()=>expect(screen.getByRole("status").textContent).toBe("File deleted in this change."));}
  async chooseAvailableRevision() {fireEvent.click(screen.getByRole("button",{name:"View Before"}));}
  fail() {this.failure=true;}
  async shouldShowError() {await waitFor(()=>expect(screen.getByRole("alert").textContent).toBe("Preview unavailable"));}
  recover() {this.failure=false;fireEvent.click(screen.getByRole("button",{name:"Retry"}));}
  deferFirstReply() {this.pending=true;}
  async finishOldReply() {await act(async()=>this.finish?.({content:"Stale reply"}));}
  shouldCancelFirstRequest() {expect(this.requests[0]?.signal.aborted).toBe(true);}
  close() {this.view?.unmount();}
  returnToDiff() {fireEvent.click(screen.getByRole("radio",{name:"Diff"}));expect(this.back).toHaveBeenCalledOnce();}
}
let preview:PreviewDriver;
beforeEach(()=>{preview=new PreviewDriver();});
afterEach(cleanup);

it("loads the complete After document on demand and switches to Before",async()=>{
  preview.open();

  await preview.shouldRequest("after");
  await preview.shouldShow("Complete after document");
  await preview.choose("before");

  await preview.shouldRequest("before");
  await preview.shouldShow("Complete before document");
  preview.shouldShowCommentGuidance();
  preview.returnToDiff();
});
it("offers the existing revision for a deleted file",async()=>{
  preview.missing("after");
  preview.open();

  await preview.shouldShowMissingAfter();
  await preview.chooseAvailableRevision();

  await preview.shouldShow("Complete before document");
});
it("shows a loading failure and retries only on request",async()=>{
  preview.fail();
  preview.open();

  await preview.shouldShowError();
  preview.recover();

  await preview.shouldShow("Complete after document");
});
it("cancels stale revision waits and ignores late replies",async()=>{
  preview.deferFirstReply();
  preview.open();
  await preview.shouldRequest("after");

  await preview.choose("before");
  await preview.shouldShow("Complete before document");
  await preview.finishOldReply();

  preview.shouldCancelFirstRequest();
  await preview.shouldShow("Complete before document");
});
it("cancels a pending preview request when leaving the panel",async()=>{
  preview.deferFirstReply();
  preview.open();
  await preview.shouldRequest("after");

  preview.close();

  preview.shouldCancelFirstRequest();
});
