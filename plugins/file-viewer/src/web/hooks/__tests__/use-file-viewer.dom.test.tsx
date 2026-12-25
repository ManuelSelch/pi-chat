// @vitest-environment jsdom
import type {ReactNode} from "react";
import {act,renderHook,waitFor,cleanup} from "@testing-library/react";
import {beforeEach,afterEach,it,expect,vi} from "vitest";
import type {PiClient} from "@manuelselch/pi-sdk";
import type {PluginUIHost} from "@manuelselch/pi-sdk/plugins";
import {FileViewerProvider,useFileViewer,useDraftPresence} from "../../stores/FileViewerProvider.js";
import {useFileViewerPanel} from "../use-file-viewer.js";
import {useFileLink} from "../use-file-link.js";
import {sendReview} from "@manuelselch/pi-code-review/delivery";
vi.mock("@manuelselch/pi-code-review/delivery",()=>({sendReview:vi.fn()}));

let host:PluginUIHost;
let read:ReturnType<typeof vi.fn>;
let list:ReturnType<typeof vi.fn>;
let scan:ReturnType<typeof vi.fn>;
let contents:Record<string,{hash:string;content:string}>;
let openPanel:ReturnType<typeof vi.fn<(id:string)=>boolean>>;
beforeEach(()=>{
  openPanel=vi.fn(()=>true);
  contents={"one.ts":{hash:"one",content:"first\nsecond"},"two.ts":{hash:"two",content:"other"}};
  read=vi.fn(async({path}:{path:string})=>({ok:true,value:{path,...contents[path]}}));
  list=vi.fn(async()=>({ok:true,value:[]}));
  scan=vi.fn(async()=>({ok:true,value:[{name:"one.ts",path:"one.ts",kind:"file"}]}));
  const client={plugin:()=>({read,list,scan})} as unknown as PiClient;
  host={activeSessionId:"session",projectPath:"/project",connected:true,sessions:[{sessionId:"session",status:"idle"},{sessionId:"other",status:"idle"}],request:async invoke=>invoke(client),createSession:vi.fn(),focusSession:vi.fn(),focusComposer:vi.fn(),openQuickSwitcher:vi.fn(),useOverlayFocus:()=>({returnFocus:false,onExitTransitionEnd:vi.fn()})};
  vi.mocked(sendReview).mockReset().mockResolvedValue();
});
afterEach(cleanup);
function wrapper({children}:{children:ReactNode}) {return <FileViewerProvider host={host}>{children}</FileViewerProvider>;}
function setup() {return renderHook(()=>({panel:useFileViewerPanel(),openLink:useFileLink({openPanel}),store:useFileViewer(),hasDraft:useDraftPresence("session")}),{wrapper});}
async function open(view:ReturnType<typeof setup>,path="one.ts") {
  act(()=>view.result.current.panel.onSelect(path));
  await waitFor(()=>expect(view.result.current.panel.file?.path).toBe(path));
  await waitFor(()=>expect(view.result.current.panel.loading).toBe(false));
}
function comment(view:ReturnType<typeof setup>,body="Fix it") {
  act(()=>view.result.current.panel.onBegin(1));
  act(()=>view.result.current.panel.onDraft(body));
  act(()=>view.result.current.panel.onSave());
}
it("opens inside Files, keeps explicit tabs and restores the Files selection and draft",async()=>{
  const view=setup();
  await open(view);
  act(()=>view.result.current.panel.onBegin(1));
  act(()=>view.result.current.panel.onDraft("Keep this text"));
  expect(view.result.current.panel.state.activeTab).toBeNull();
  expect(view.result.current.panel.state.preview).toBeNull();

  const scope=view.result.current.panel.scope!;
  act(()=>view.result.current.panel.onOpenInTab());
  expect(view.result.current.panel.state.activeTab).toBe("one.ts");
  expect(view.result.current.panel.state.kept).toEqual(["one.ts"]);
  await open(view,"two.ts");
  expect(view.result.current.panel.state.activeTab).toBeNull();
  act(()=>view.result.current.store.selectTab(scope,"one.ts"));
  expect(view.result.current.panel.state.selected).toBe("one.ts");
  expect(view.result.current.panel.state.editor?.body).toBe("Keep this text");
  act(()=>view.result.current.store.closeTab(scope,"one.ts"));
  expect(view.result.current.panel.state.activeTab).toBeNull();
  expect(view.result.current.panel.state.selected).toBe("two.ts");
});

it("keeps the existing replaceable preview for links without replacing the Files selection",async()=>{
  const view=setup();
  await open(view);
  await act(async()=>view.result.current.openLink!({sessionId:"session",path:"two.ts",line:1}));
  expect(view.result.current.panel.state.preview).toBe("two.ts");
  expect(view.result.current.panel.state.activeTab).toBe("two.ts");

  await act(async()=>view.result.current.openLink!({sessionId:"session",path:"one.ts",line:2}));
  expect(view.result.current.panel.state.preview).toBe("one.ts");
  expect(view.result.current.panel.state.activeTab).toBe("one.ts");
  expect(view.result.current.panel.state.target?.line).toBe(2);

  const scope=view.result.current.panel.scope!;
  act(()=>view.result.current.store.selectTab(scope,null));
  expect(view.result.current.panel.state.activeTab).toBeNull();
  expect(view.result.current.panel.state.selected).toBe("one.ts");
  expect(view.result.current.panel.state.target).toBeNull();
});

it("opens canonical server paths and repeated line targets without losing review drafts",async()=>{
  const view=setup();
  await open(view);
  act(()=>view.result.current.panel.onBegin(1));
  act(()=>view.result.current.panel.onDraft("Keep my draft"));
  read.mockResolvedValue({ok:true,value:{path:"src/other.ts",hash:"other",content:"first\nsecond\nthird"}});

  await act(async()=>view.result.current.openLink!({sessionId:"session",path:"/project/src/other.ts",line:2,endLine:3}));

  expect(openPanel).toHaveBeenCalledWith("file-viewer.files");
  expect(read).toHaveBeenLastCalledWith({sessionId:"session",path:"/project/src/other.ts"});
  expect(view.result.current.panel.state.selected).toBe("src/other.ts");
  expect(view.result.current.panel.state.expanded).toContain("src");
  expect(view.result.current.panel.state.target).toMatchObject({line:2,endLine:3});
  expect(view.result.current.panel.state.editor?.body).toBe("Keep my draft");
  const revision=view.result.current.panel.state.target!.revision;

  await act(async()=>view.result.current.openLink!({sessionId:"session",path:"src/other.ts",line:2,endLine:3}));

  expect(view.result.current.panel.state.target!.revision).toBeGreaterThan(revision);
  await act(async()=>view.result.current.openLink!({sessionId:"session",path:"src/other.ts"}));
  expect(view.result.current.panel.state.target).toBeNull();
});

it("keeps navigation errors inline and rejects stale sessions or unavailable panels",async()=>{
  const view=setup();
  read.mockResolvedValue({ok:false,error:{message:"Only UTF-8 text files can be viewed here."}});

  await act(async()=>view.result.current.openLink!({sessionId:"session",path:"report.pdf",line:2}));

  expect(view.result.current.panel.state.errors["file:report.pdf"]).toContain("Only UTF-8");
  expect(view.result.current.panel.file).toBeUndefined();
  read.mockClear();
  await expect(view.result.current.openLink!({sessionId:"other",path:"one.ts"})).rejects.toMatchObject({name:"AbortError"});
  openPanel.mockReturnValue(false);
  await expect(view.result.current.openLink!({sessionId:"session",path:"one.ts"})).rejects.toThrow("unavailable");
  expect(read).not.toHaveBeenCalled();
});

it("does not let late link reads replace a newer file selection",async()=>{
  const view=setup();
  let resolve!: (value:unknown)=>void;
  read.mockImplementationOnce(()=>new Promise(done=>{resolve=done;}));
  let pending!:Promise<void>;
  act(()=>{pending=view.result.current.openLink!({sessionId:"session",path:"old.ts",line:1});});
  await open(view,"two.ts");

  await act(async()=>{resolve({ok:true,value:{path:"old.ts",hash:"old",content:"old"}});await pending;});

  expect(view.result.current.panel.state.selected).toBe("two.ts");
  expect(view.result.current.panel.state.target).toBeNull();
});

it("keeps file selection, comments and unfinished editors above panel mounts",async()=>{
  const view=setup();
  await open(view);
  act(()=>view.result.current.panel.onBegin(2));
  act(()=>view.result.current.panel.onDraft("Unfinished"));
  await open(view,"two.ts");
  expect(view.result.current.panel.state.editor?.body).toBe("Unfinished");
  expect(view.result.current.hasDraft).toBe(true);
  await open(view);
  expect(view.result.current.panel.state.editor?.body).toBe("Unfinished");
  act(()=>view.result.current.panel.onSave());
  expect(view.result.current.panel.state.comments[0]).toMatchObject({line:2,excerpt:"second",body:"Unfinished"});
});
it("scans only on a path filter, caches success, and preserves selection and drafts",async()=>{
  const view=setup();
  await open(view);
  act(()=>view.result.current.panel.onBegin(1));
  act(()=>view.result.current.panel.onDraft("Keep draft"));
  expect(scan).not.toHaveBeenCalled();

  act(()=>view.result.current.panel.onQuery("one"));
  await waitFor(()=>expect(view.result.current.panel.state.searchFiles).toHaveLength(1));

  expect(scan).toHaveBeenCalledOnce();
  expect(view.result.current.panel.state.selected).toBe("one.ts");
  expect(view.result.current.panel.state.editor?.body).toBe("Keep draft");

  act(()=>view.result.current.panel.onQuery(""));
  act(()=>view.result.current.panel.onQuery("two"));
  expect(scan).toHaveBeenCalledOnce();

  act(()=>view.result.current.panel.onRefresh());
  await waitFor(()=>expect(scan).toHaveBeenCalledTimes(2));
});

it("retains scan errors until explicit retry and isolates project filters",async()=>{
  const view=setup();
  scan.mockResolvedValueOnce({ok:false,error:{message:"Scan limit reached. Clear the filter to browse folders."}});

  act(()=>view.result.current.panel.onQuery("one"));
  await waitFor(()=>expect(view.result.current.panel.state.scanError).toContain("Scan limit"));
  expect(view.result.current.panel.state.searchFiles).toBeNull();
  expect(scan).toHaveBeenCalledOnce();

  act(()=>view.result.current.panel.onScanRetry());
  await waitFor(()=>expect(view.result.current.panel.state.searchFiles).toHaveLength(1));

  host={...host,projectPath:"/other-project"};
  view.rerender();
  expect(view.result.current.panel.state.query).toBe("");
  expect(view.result.current.panel.state.searchFiles).toBeNull();
  host={...host,projectPath:"/project"};
  view.rerender();
  expect(view.result.current.panel.state.query).toBe("one");
  expect(scan).toHaveBeenCalledTimes(2);
});

it("validates every file before sending one captured-session batch and locks duplicate clicks",async()=>{
  const view=setup();await open(view);comment(view);
  await open(view,"two.ts");comment(view,"Other note");
  let delivered!:()=>void;
  vi.mocked(sendReview).mockImplementation(()=>new Promise(resolve=>{delivered=resolve;}));
  act(()=>{view.result.current.panel.onSend();view.result.current.panel.onSend();});
  await waitFor(()=>expect(sendReview).toHaveBeenCalledOnce());
  expect(view.result.current.panel.state.comments).toHaveLength(2);
  expect(view.result.current.panel.state.sending).toBe(true);
  expect(sendReview).toHaveBeenCalledWith(expect.anything(),"session",expect.objectContaining({ hiddenContext:expect.stringContaining('"path": "two.ts"') }));
  host={...host,activeSessionId:"other"};view.rerender();
  await act(async()=>delivered());
  expect(view.result.current.panel.state.comments).toHaveLength(0);
  host={...host,activeSessionId:"session"};view.rerender();
  expect(view.result.current.panel.state.comments).toHaveLength(0);
});
it("rejects transcript navigation during review validation without changing snapshots or drafts",async()=>{
  const view=setup();
  await open(view);
  comment(view);
  let finish!: (value:unknown)=>void;
  read.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  act(()=>view.result.current.panel.onSend());
  await waitFor(()=>expect(view.result.current.panel.state.sending).toBe(true));
  const reads=read.mock.calls.length;

  await expect(view.result.current.openLink!({sessionId:"session",path:"two.ts",line:1})).rejects.toThrow("Wait for review delivery");

  expect(read).toHaveBeenCalledTimes(reads);
  expect(view.result.current.panel.state.selected).toBe("one.ts");
  expect(view.result.current.panel.state.comments).toHaveLength(1);
  await act(async()=>finish({ok:true,value:{path:"one.ts",hash:"changed",content:"changed"}}));
  await waitFor(()=>expect(view.result.current.panel.state.sending).toBe(false));
  expect(sendReview).not.toHaveBeenCalled();
  expect(view.result.current.panel.state.comments).toHaveLength(1);
});

it("refuses changed files at send time without silently relocating comments",async()=>{
  const view=setup();await open(view);comment(view);
  contents["one.ts"]={hash:"changed",content:"inserted\nfirst\nsecond"};
  act(()=>view.result.current.panel.onSend());
  await waitFor(()=>expect(view.result.current.panel.state.error).toContain("Files changed"));
  expect(sendReview).not.toHaveBeenCalled();
  expect(view.result.current.panel.stale).toHaveLength(1);
  expect(view.result.current.panel.state.comments[0]).toMatchObject({line:1,excerpt:"first",hash:"one"});
});
it("retains uncertain delivery without automatically retrying",async()=>{
  const view=setup();await open(view);comment(view);
  vi.mocked(sendReview).mockRejectedValue(new Error("Delivery unconfirmed; check chat."));
  act(()=>view.result.current.panel.onSend());
  await waitFor(()=>expect(view.result.current.panel.state.error).toContain("unconfirmed"));
  expect(view.result.current.panel.state.comments).toHaveLength(1);
  expect(sendReview).toHaveBeenCalledOnce();
});
it("blocks sending while editing, disconnected or busy and isolates sessions",async()=>{
  const view=setup();await open(view);
  act(()=>view.result.current.panel.onBegin(1));
  act(()=>view.result.current.panel.onDraft("Draft"));
  expect(view.result.current.panel.canSend).toBe(false);
  act(()=>view.result.current.panel.onSave());
  expect(view.result.current.panel.canSend).toBe(true);
  host={...host,connected:false};view.rerender();
  expect(view.result.current.panel.canSend).toBe(false);
  host={...host,connected:true,sessions:[{sessionId:"session",status:"running"}]};view.rerender();
  expect(view.result.current.panel.canSend).toBe(false);
  host={...host,activeSessionId:"other"};view.rerender();
  expect(view.result.current.panel.state.comments).toHaveLength(0);
  expect(view.result.current.hasDraft).toBe(true);
});
it("marks missing files stale and keeps path-specific errors actionable",async()=>{
  const view=setup();await open(view);comment(view);
  read.mockResolvedValue({ok:false,error:{message:"File no longer exists."}});
  act(()=>view.result.current.panel.onRefresh());
  await waitFor(()=>expect(view.result.current.panel.state.errors["file:one.ts"]).toContain("no longer exists"));
  expect(view.result.current.panel.file).toBeUndefined();
  expect(view.result.current.panel.stale).toHaveLength(1);
  expect(view.result.current.panel.canSend).toBe(false);
});
it("loads folders lazily, caches on collapse and can retry failures",async()=>{
  const view=setup();
  await waitFor(()=>expect(list).toHaveBeenCalledTimes(1));
  list.mockResolvedValueOnce({ok:false,error:{message:"Cannot read folder"}});
  act(()=>view.result.current.panel.onToggle("src"));
  await waitFor(()=>expect(view.result.current.panel.state.errors["directory:src"]).toBe("Cannot read folder"));
  act(()=>view.result.current.panel.onRetry("src"));
  await waitFor(()=>expect(view.result.current.panel.state.directories.src).toEqual([]));
  act(()=>view.result.current.panel.onToggle("src"));
  act(()=>view.result.current.panel.onToggle("src"));
  expect(list).toHaveBeenCalledTimes(3);
});
it("ignores an older read after a newer refresh",async()=>{
  const view=setup();
  let old!:(value:unknown)=>void;
  read.mockImplementationOnce(()=>new Promise(resolve=>{old=resolve;}));
  act(()=>view.result.current.panel.onSelect("one.ts"));
  await waitFor(()=>expect(read).toHaveBeenCalledTimes(1));
  act(()=>view.result.current.panel.onRefresh());
  await waitFor(()=>expect(view.result.current.panel.file?.hash).toBe("one"));
  await act(async()=>old({ok:true,value:{path:"one.ts",hash:"obsolete",content:"obsolete"}}));
  expect(view.result.current.panel.file?.hash).toBe("one");
});
