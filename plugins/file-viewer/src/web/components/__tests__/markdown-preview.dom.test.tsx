// @vitest-environment jsdom
import type { ReactNode } from "react";
import type { PluginSidePanelProps } from "@manuelselch/pi-sdk/plugins";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { afterEach, expect, it, vi } from "vitest";
import type { CodeViewProps } from "@pierre/diffs/react";
import type { FileSnapshot } from "../../../contract.js";
import { FileViewerContainer } from "../FileViewerContainer.js";

const {panel}=vi.hoisted(()=>({panel:vi.fn()}));
vi.mock("../../hooks/use-file-viewer.js",()=>({useFileViewerPanel:()=>panel()}));
vi.mock("../FileNavigation.js",()=>({FileNavigation:()=>null}));
vi.mock("@pierre/diffs/react",()=>({
  WorkerPoolContextProvider:({children}:{children:ReactNode})=>children,
  // Adapter-only: the real renderer's geometry, workers and highlighting are verified by browser scenarios.
  CodeView:(props:CodeViewProps<{id:string},undefined>)=>{const render=props.renderAnnotation as unknown as ((arg:{metadata:{id:string}})=>ReactNode)|undefined;return <div data-testid="source-renderer">{render?.({metadata:{id:"c"}})}</div>;},
}));
vi.mock("@manuelselch/pi-code-review/markdown",()=>({MarkdownPreview:({content}:{content:string})=><article>{content}</article>}));

const file:FileSnapshot={path:"docs/guide.md",hash:"hash",content:"# Guide\n\nComplete document body."};
function baseView() {
  return {
    host:{connected:true,activeSessionId:"session",projectPath:"/project",sessions:[],request:vi.fn()},
    scope:{key:"s",sessionId:"session",projectPath:"/project"},
    organization:"folders" as const,onOrganizationChange:vi.fn(),
    state:{selected:file.path,expanded:[],directories:{},categoryFiles:null,scanning:false,scanError:null,files:{[file.path]:file},loading:{},errors:{},comments:[],editor:null as {id:string;body:string}|null,sending:false,error:null,wrap:true},
    file,loading:false,stale:[],waiting:false,canSend:false,
    registerSelectionReader:vi.fn(),
    onScanRetry:vi.fn(),onBegin:vi.fn(),onRemove:vi.fn(),onSelect:vi.fn(),onToggle:vi.fn(),onRetry:vi.fn(),onRefresh:vi.fn(),onWrap:vi.fn(),onDraft:vi.fn(),onCancel:vi.fn(),onSave:vi.fn(),onEdit:vi.fn(),onSend:vi.fn(),
  };
}
const toolbar: PluginSidePanelProps<ReactNode> = {
  renderToolbar: (actions, placement) => <div role="group" aria-label={placement==="start" ? "Files navigation controls" : "Files toolbar"}>{actions}</div>,
  RefreshAction: ({ label, disabled, onRefresh }) => <button aria-label={label} disabled={disabled} onClick={onRefresh}/>,
};
function open(overrides:Partial<ReturnType<typeof baseView>>={}) {
  const view={...baseView(),...overrides};
  panel.mockReturnValue(view);
  return {...render(<MantineProvider env="test"><FileViewerContainer {...toolbar}/></MantineProvider>),view};
}
const firstLineAction=()=>screen.getByRole("button",{name:"Add comment on first line"}) as HTMLButtonElement;
const viewOptions=()=>screen.getByRole("button",{name:"View options"});
const wrapAction=()=>screen.getByRole("menuitemcheckbox",{name:"Wrap long lines"}) as HTMLButtonElement;
afterEach(()=>{cleanup();vi.clearAllMocks();});

it("offers Preview only for Markdown and renders the complete file instead of source lines",async()=>{
  open();

  expect((screen.getByRole("radio",{name:"Source"}) as HTMLInputElement).checked).toBe(true);
  expect(document.querySelectorAll(".tabler-icon-code")).toHaveLength(1);
  expect(document.querySelectorAll(".tabler-icon-eye")).toHaveLength(1);
  const source=await screen.findByRole("region",{name:"Source for "+file.path});

  fireEvent.click(screen.getByRole("radio",{name:"Preview"}));

  await waitFor(()=>expect(screen.getByRole("article").textContent).toBe(file.content));
  expect(screen.getByRole("region",{name:"Markdown preview for "+file.path})).toBeTruthy();
  expect(screen.getByText("Add comments in Source")).toBeTruthy();
  expect(source.isConnected).toBe(true);
  expect(source.closest("[inert]")?.getAttribute("aria-hidden")).toBe("true");
});
it("keeps the mounted source renderer and its comment draft while previewing",async()=>{
  open({state:{...baseView().state,editor:{id:"c",body:"Keep this draft"}}});
  const renderer=await screen.findByTestId("source-renderer");

  fireEvent.click(screen.getByRole("radio",{name:"Preview"}));
  await waitFor(()=>expect(screen.getByRole("article")).toBeTruthy());

  expect(screen.getByTestId("source-renderer")).toBe(renderer);
  expect((screen.getByRole("textbox",{name:"Review comment",hidden:true}) as HTMLTextAreaElement).value).toBe("Keep this draft");

  fireEvent.click(screen.getByRole("radio",{name:"Source"}));

  await waitFor(()=>expect(screen.queryByRole("article")).toBeNull());
  expect(screen.getByTestId("source-renderer")).toBe(renderer);
});
it("disables the source comment action in Preview and restores it in Source",async()=>{
  const {view}=open({state:{...baseView().state,editor:null}});
  await screen.findByTestId("source-renderer");
  const options=viewOptions();

  fireEvent.click(screen.getByRole("radio",{name:"Preview"}));
  await waitFor(()=>expect(screen.getByRole("article")).toBeTruthy());
  expect(firstLineAction().disabled).toBe(true);
  expect(viewOptions()).toBe(options);
  fireEvent.click(options);
  expect(wrapAction().disabled).toBe(true);
  fireEvent.click(options);

  fireEvent.click(screen.getByRole("radio",{name:"Source"}));

  await waitFor(()=>expect(firstLineAction().disabled).toBe(false));
  fireEvent.click(options);
  expect(wrapAction().disabled).toBe(false);
  fireEvent.click(wrapAction());
  expect(view.onWrap).toHaveBeenCalledOnce();
});
it("shows plain source without a view control for non-Markdown files",()=>{
  const plain:FileSnapshot={path:"src/main.ts",hash:"hash",content:"export const value = 1;"};
  open({file:plain,state:{...baseView().state,selected:plain.path,files:{[plain.path]:plain}}});

  expect(screen.getByRole("region",{name:"Source for src/main.ts"})).toBeTruthy();
  expect(screen.queryByRole("radio",{name:"Preview"})).toBeNull();
});
it("returns to Source when another file without Markdown preview is selected",async()=>{
  const {rerender,view}=open();
  fireEvent.click(screen.getByRole("radio",{name:"Preview"}));
  await waitFor(()=>expect(screen.getByRole("article")).toBeTruthy());

  const plain:FileSnapshot={path:"src/main.ts",hash:"hash",content:"export const value = 1;"};
  panel.mockReturnValue({...view,file:plain,state:{...view.state,selected:plain.path,files:{[plain.path]:plain}}});
  rerender(<MantineProvider><FileViewerContainer {...toolbar}/></MantineProvider>);

  await waitFor(()=>expect(screen.queryByRole("article")).toBeNull());
  expect(screen.getByRole("region",{name:"Source for src/main.ts"})).toBeTruthy();
});
