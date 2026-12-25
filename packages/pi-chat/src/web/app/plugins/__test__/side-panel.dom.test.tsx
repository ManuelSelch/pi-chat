// @vitest-environment jsdom
import { useState, type ReactNode } from "react";
import type { PluginSidePanelProps } from "@manuelselch/pi-sdk/plugins";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { PluginProvider } from "../PluginProvider.js";
import { SidePanelProvider, SidePanelToggle, PluginSidePanel, useSidePanel } from "../SidePanelProvider.js";
import { host } from "./plugin-fixture.js";

afterEach(cleanup);

it("reveals a rootless tab, keeps its content mounted, and reopens it from the shared launcher", async () => {
  function useTabs() {
    const [activeId, select] = useState<string | null>(null);
    const [visible, setVisible] = useState(true);
    return {
      tabs: visible ? [{ id: "outline", label: "Outline" }] : [], activeId, select,
      reveal: { id: "outline", token: "request-1" },
      close() { select(null); setVisible(false); },
      launchers: visible ? [] : [{ id: "outline", label: "Outline", run() { setVisible(true); select("outline"); } }],
    };
  }
  const plugins = [{ id: "example", ui: { Provider: ({ children }: { children: ReactNode }) => children, contributions: [
    { id: "example.files", placement: "side-panel" as const, label: "Files", pinned: true, Icon: () => null, Component: () => <div>File explorer</div> },
    { id: "example.previews", placement: "side-panel" as const, label: "Previews", tabOnly: true, keepMounted: true, useTabs, Icon: () => null, Component: () => <input aria-label="Preview content" /> },
  ] } }];
  render(<MantineProvider><PluginProvider plugins={plugins} host={{ ...host, activeSessionId: "session" }}><SidePanelProvider view="transcript"><SidePanelToggle/><PluginSidePanel/></SidePanelProvider></PluginProvider></MantineProvider>);

  expect(await screen.findByRole("tab", { name: "Outline", selected: true })).toBeTruthy();
  const content = screen.getByRole("textbox", { name: "Preview content" });
  expect(screen.queryByRole("tab", { name: "Previews" })).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: "Files" }));
  expect(screen.queryByRole("textbox", { name: "Preview content" })).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: "Outline" }));
  expect(screen.getByRole("textbox", { name: "Preview content" })).toBe(content);
  const toggle = screen.getByRole("button", { name: "Toggle side panel" });
  fireEvent.click(toggle);
  expect(screen.queryByRole("complementary")).toBeNull();
  fireEvent.click(toggle);
  expect(screen.getByRole("textbox", { name: "Preview content" })).toBe(content);

  fireEvent.click(screen.getByRole("button", { name: "Close Outline" }));
  expect(screen.queryByRole("complementary")).toBeNull();
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(toggle);
  expect(screen.getByRole("tab", { name: "Files", selected: true })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Open plugin tab" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Outline" }));
  expect(screen.getByRole("tab", { name: "Outline", selected: true })).toBeTruthy();
});

it("retains visited pinned content only while the panel stays open", () => {
  const plugins = [{ id: "example", ui: { Provider: ({ children }: { children: ReactNode }) => children, contributions: [
    { id: "example.files", placement: "side-panel" as const, label: "Files", pinned: true, Icon: () => null, Component: () => null },
    { id: "example.changes", placement: "side-panel" as const, label: "Changes", pinned: true, keepMounted: true, Icon: () => null, Component: () => <input aria-label="Filter changes" /> },
  ] } }];
  render(<MantineProvider><PluginProvider plugins={plugins} host={host}><SidePanelProvider view="transcript"><SidePanelToggle/><PluginSidePanel/></SidePanelProvider></PluginProvider></MantineProvider>);

  const toggle = screen.getByRole("button", { name: "Toggle side panel" });
  fireEvent.click(toggle);
  expect(screen.queryByLabelText("Filter changes")).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: "Changes" }));
  const filter = screen.getByRole("textbox", { name: "Filter changes" });
  fireEvent.click(screen.getByRole("tab", { name: "Files" }));
  expect(screen.queryByRole("textbox", { name: "Filter changes" })).toBeNull();
  expect(filter.isConnected).toBe(true);
  fireEvent.click(screen.getByRole("tab", { name: "Changes" }));
  expect(screen.getByRole("textbox", { name: "Filter changes" })).toBe(filter);

  fireEvent.click(toggle);
  expect(filter.isConnected).toBe(false);
});

it("focuses a saved app with arrow navigation without starting it or offering a close action", () => {
  const selectApp = vi.fn();
  function useTabs() {
    const [activeId, setActive] = useState<string | null>(null);
    return {
      tabs: [{ id: "dashboard", label: "Dashboard", manualActivation: true, indicator: { tone: "neutral" as const, label: "Stopped" } }],
      activeId, select(id: string | null) { selectApp(id); setActive(id); },
    };
  }
  const plugins = [{ id: "example", ui: { Provider: ({ children }: { children: ReactNode }) => children, contributions: [
    { id: "example.files", placement: "side-panel" as const, label: "Files", pinned: true, Icon: () => null, Component: () => <div>Files content</div> },
    { id: "example.widgets", placement: "side-panel" as const, label: "Project Widgets", tabOnly: true, useTabs, Icon: () => null, Component: () => <div>App content</div> },
  ] } }];
  render(<MantineProvider><PluginProvider plugins={plugins} host={{ ...host, activeSessionId: "session" }}><SidePanelProvider view="transcript"><SidePanelToggle/><PluginSidePanel/></SidePanelProvider></PluginProvider></MantineProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Toggle side panel" }));
  const dashboard = screen.getByRole("tab", { name: "Dashboard", description: "Stopped" });
  fireEvent.keyDown(screen.getByRole("tab", { name: "Files" }), { key: "ArrowRight" });
  expect(document.activeElement).toBe(dashboard);
  expect(selectApp).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Close Dashboard" })).toBeNull();
  fireEvent.click(dashboard);
  expect(selectApp).toHaveBeenCalledWith("dashboard");
  expect(screen.getByRole("tab", { name: "Dashboard", selected: true })).toBeTruthy();
});

it("opens an available plugin from the launcher, reuses its tab, and remembers it after hiding the split", async () => {
  const plugins = [{ id: "example", ui: { Provider: ({ children }: { children: ReactNode }) => children, contributions: [
    { id: "example.files", placement: "side-panel" as const, label: "Files", pinned: true, Icon: () => null, Component: () => <div>File explorer</div> },
    { id: "example.terminal", placement: "side-panel" as const, label: "Terminal", Icon: () => null, Component: () => <div>Terminal content</div> },
  ] } }];
  render(<MantineProvider><PluginProvider plugins={plugins} host={host}><SidePanelProvider view="transcript"><SidePanelToggle/><PluginSidePanel/></SidePanelProvider></PluginProvider></MantineProvider>);
  const toggle = screen.getByRole("button", { name: "Toggle side panel" });
  fireEvent.click(toggle);
  expect(screen.queryByRole("tab", { name: "Terminal" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Open plugin tab" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Terminal" }));
  expect(screen.getByRole("tab", { name: "Terminal", selected: true })).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  fireEvent.click(toggle);
  fireEvent.click(toggle);
  expect(screen.getByRole("tab", { name: "Terminal", selected: true })).toBeTruthy();
  fireEvent.click(screen.getByRole("tab", { name: "Files" }));
  const launcher = screen.getByRole("button", { name: "Open plugin tab" });
  fireEvent.click(launcher);
  expect(launcher.getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(await screen.findByRole("menuitem", { name: "Terminal" }));
  expect(screen.getAllByRole("tab", { name: "Terminal" })).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Close Terminal" }));
  expect(screen.getByRole("tab", { name: "Files", selected: true })).toBeTruthy();
  expect(screen.queryByRole("tab", { name: "Terminal" })).toBeNull();
});

it("renders only the selected panel's header actions beside its tabs and with a single contribution", () => {
  const plugins = [{ id: "example", ui: { Provider: ({ children }: { children: React.ReactNode }) => children, contributions: [
    { id: "example.one", placement: "side-panel" as const, label: "One", pinned: true, Icon: () => null, Header: () => <button>First action</button>, Component: () => <div>First content</div> },
    { id: "example.two", placement: "side-panel" as const, label: "Two", pinned: true, Icon: () => null, Component: () => <div>Second content</div> },
  ] } }];
  const content = (registered = plugins) => <MantineProvider><PluginProvider plugins={registered} host={host}><SidePanelProvider view="transcript"><SidePanelToggle/><PluginSidePanel/></SidePanelProvider></PluginProvider></MantineProvider>;
  const view = render(content());

  fireEvent.click(screen.getByRole("button", { name: "Toggle side panel" }));

  const action = screen.getByRole("button", { name: "First action" });
  const header = screen.getByRole("tablist").parentElement!;
  expect(header.contains(action)).toBe(true);
  expect(screen.getByRole("group", { name: "One toolbar" }).contains(action)).toBe(true);
  expect(header.querySelector('[aria-selected="true"]')?.getAttribute("aria-label")).toBe("One");
  fireEvent.click(screen.getByRole("tab", { name: "Two" }));

  expect(screen.queryByRole("button", { name: "First action" })).toBeNull();
  expect(screen.getByRole("tablist").parentElement).toBe(header);

  view.rerender(content([{ ...plugins[0]!, ui: { ...plugins[0]!.ui, contributions: [plugins[0]!.ui.contributions[0]!] } }]));

  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.getByRole("button", { name: "First action" })).toBeTruthy();
  expect(screen.getByText("First content")).toBeTruthy();
});

it("shows the panel's own refresh state in the toolbar and retries without losing focus", () => {
  function Files({ renderToolbar, RefreshAction }: PluginSidePanelProps<ReactNode>) {
    const [state, setState] = useState<"idle" | "loading" | "error">("idle");
    const [requests, setRequests] = useState(0);
    return <>
      {renderToolbar(<button>Show file tree</button>, "start")}
      {renderToolbar(<RefreshAction label="Refresh files" retryLabel="Retry files" state={state} onRefresh={() => {
        setRequests(count => count + 1);
        setState("loading");
      }}/>)}
      <output>{requests} refreshes</output>
      <button onClick={() => setState("error")}>Fail refresh</button>
    </>;
  }
  const plugins = [{ id: "example", ui: { Provider: ({ children }: { children: ReactNode }) => children, contributions: [
    // eslint-disable-next-line @typescript-eslint/naming-convention -- SDK component field.
    { id: "example.files", placement: "side-panel" as const, label: "Files", pinned: true, Icon: () => null, Component: Files },
    { id: "example.other", placement: "side-panel" as const, label: "Other", pinned: true, Icon: () => null, Component: () => null },
  ] } }];
  render(<MantineProvider><PluginProvider plugins={plugins} host={host}><SidePanelProvider view="transcript"><SidePanelToggle/><PluginSidePanel/></SidePanelProvider></PluginProvider></MantineProvider>);

  fireEvent.click(screen.getByRole("button", { name: "Toggle side panel" }));
  const refresh = screen.getByRole("button", { name: "Refresh files" });
  expect(screen.getByRole("group", { name: "Files toolbar" }).contains(refresh)).toBe(true);
  const tree = screen.getByRole("button", { name: "Show file tree" });
  const tabs = screen.getByRole("tablist");
  expect(tree.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(tabs.compareDocumentPosition(refresh) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  refresh.focus();
  fireEvent.click(refresh);
  fireEvent.click(refresh);

  expect(refresh.getAttribute("aria-busy")).toBe("true");
  expect(refresh.getAttribute("aria-disabled")).toBe("true");
  expect(document.activeElement).toBe(refresh);
  expect(screen.getByText("1 refreshes")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Fail refresh" }));
  const retry = screen.getByRole("button", { name: "Retry files" });
  expect(retry).toBe(refresh);
  expect(retry.getAttribute("aria-busy")).toBeNull();
  fireEvent.click(retry);
  expect(screen.getByText("2 refreshes")).toBeTruthy();

  fireEvent.click(screen.getByRole("tab", { name: "Other" }));
  expect(screen.queryByRole("button", { name: "Refresh files" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Show file tree" })).toBeNull();
});

it("does not open unavailable panels or change an existing selection", () => {
  const plugins = [{id:"example",ui:{Provider:({children}:{children:React.ReactNode})=>children,contributions:[
    {id:"example.one",placement:"side-panel" as const,label:"One",Icon:()=>null,Component:()=> <div>First content</div>},
  ]}}];
  function OpenMissing() {
    const panel = useSidePanel();
    return <button onClick={()=>{expect(panel.openPanel("missing")).toBe(false);}}>Open missing</button>;
  }
  render(<MantineProvider><PluginProvider plugins={plugins} host={host}><SidePanelProvider view="transcript"><OpenMissing/><SidePanelToggle/><PluginSidePanel/></SidePanelProvider></PluginProvider></MantineProvider>);

  fireEvent.click(screen.getByRole("button", {name:"Open missing"}));
  expect(screen.queryByRole("complementary")).toBeNull();
  fireEvent.click(screen.getByRole("button", {name:"Toggle side panel"}));
  fireEvent.click(screen.getByRole("button", {name:"Open missing"}));
  expect(screen.getByText("First content")).toBeTruthy();
});

it("expands and restores any contributed panel without remounting its state",()=>{
  const plugins = [{id:"example",ui:{Provider:({children}:{children:React.ReactNode})=>children,contributions:[
    {id:"example.one",placement:"side-panel" as const,label:"One",Icon:()=>null,Component:()=> <input aria-label="Panel draft" defaultValue=""/>},
  ]}}];
  render(<MantineProvider><PluginProvider plugins={plugins} host={host}><SidePanelProvider view="transcript"><SidePanelToggle/><PluginSidePanel/></SidePanelProvider></PluginProvider></MantineProvider>);

  expect(screen.queryByRole("button",{name:"Expand side panel"})).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"Toggle side panel"}));
  const draft = screen.getByRole("textbox",{name:"Panel draft"});
  fireEvent.change(draft,{target:{value:"Keep review state"}});
  fireEvent.click(screen.getByRole("button",{name:"Expand side panel"}));

  expect(screen.queryByRole("button",{name:"Toggle side panel"})).toBeNull();
  expect(screen.getByRole("button",{name:"Restore split view"})).toBe(document.activeElement);
  expect(screen.getByRole("complementary").getAttribute("data-expanded")).toBe("true");
  expect(screen.getByRole("textbox",{name:"Panel draft"})).toBe(draft);

  fireEvent.click(screen.getByRole("button",{name:"Restore split view"}));

  expect(screen.getByRole("button",{name:"Expand side panel"})).toBe(document.activeElement);
  expect((draft as HTMLInputElement).value).toBe("Keep review state");
  expect(screen.queryByRole("tablist")).toBeNull();
});
it("composes generic panel tabs, does not block the composer and removes its toggle without contributions",()=>{
  const plugins = [{id:"example",ui:{Provider:({children}:{children:React.ReactNode})=>children,contributions:[
    {id:"example.one",placement:"side-panel" as const,label:"One",pinned:true,Icon:()=>null,Component:()=> <div>First content</div>},
    {id:"example.two",placement:"side-panel" as const,label:"Two",pinned:true,Icon:()=>null,Component:()=> <div>Second content</div>},
  ]}}];
  const content = (registered=plugins)=><MantineProvider><PluginProvider plugins={registered} host={host}><SidePanelProvider view="transcript"><SidePanelToggle/><textarea aria-label="Composer"/><PluginSidePanel/></SidePanelProvider></PluginProvider></MantineProvider>;
  const view = render(content());

  fireEvent.click(screen.getByRole("button",{name:"Toggle side panel"}));
  expect(screen.getByText("First content")).toBeTruthy();
  expect(screen.getByRole("tab",{name:"One",selected:true})).toBeTruthy();
  fireEvent.click(screen.getByRole("tab",{name:"Two"}));
  const second = screen.getByText("Second content");
  fireEvent.click(screen.getByRole("button",{name:"Expand side panel"}));
  expect(screen.getByText("Second content")).toBe(second);
  fireEvent.click(screen.getByRole("button",{name:"Restore split view"}));
  expect(screen.getByRole("tab",{name:"Two"}).getAttribute("aria-selected")).toBe("true");
  fireEvent.change(screen.getByRole("textbox",{name:"Composer"}),{target:{value:"Still usable"}});
  expect((screen.getByRole("textbox",{name:"Composer"}) as HTMLTextAreaElement).value).toBe("Still usable");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("button",{name:"Close side panel"})).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"Toggle side panel"}));
  expect(screen.getByRole("button",{name:"Toggle side panel"}).getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("complementary",{name:"Side panel"})).toBeNull();
  view.rerender(content([{...plugins[0]!,ui:{...plugins[0]!.ui,contributions:[plugins[0]!.ui.contributions[0]!]}}]));
  fireEvent.click(screen.getByRole("button",{name:"Toggle side panel"}));
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.getByText("First content")).toBeTruthy();
  view.rerender(content([]));
  expect(screen.queryByRole("button",{name:"Toggle side panel"})).toBeNull();
});
it("keeps other panels available when a contextual panel disappears",()=>{
  const plugins = [{id:"example",ui:{Provider:({children}:{children:React.ReactNode})=>children,contributions:[
    {id:"example.transcript",placement:"side-panel" as const,label:"Transcript",Icon:()=>null,Component:()=> <div>Transcript content</div>,available:(context:{view:"home" | "transcript"})=>context.view==="transcript"},
    {id:"example.always",placement:"side-panel" as const,label:"Always",Icon:()=>null,Component:()=> <div>Always content</div>},
  ]}}];
  const content = (view:"home" | "transcript")=><MantineProvider><PluginProvider plugins={plugins} host={host}><SidePanelProvider view={view}><SidePanelToggle/><PluginSidePanel/></SidePanelProvider></PluginProvider></MantineProvider>;
  const rendered = render(content("transcript"));

  fireEvent.click(screen.getByRole("button",{name:"Toggle side panel"}));
  expect(screen.getByText("Transcript content")).toBeTruthy();
  rendered.rerender(content("home"));

  expect(screen.queryByText("Transcript content")).toBeNull();
  expect(screen.getByText("Always content")).toBeTruthy();
  expect(screen.getByRole("button",{name:"Toggle side panel"}).getAttribute("aria-expanded")).toBe("true");
});
it("filters panels by view and closes when none remain available",()=>{
  const plugins = [{id:"example",ui:{Provider:({children}:{children:React.ReactNode})=>children,contributions:[
    {id:"example.transcript",placement:"side-panel" as const,label:"Transcript",Icon:()=>null,Component:()=> <div>Transcript content</div>,available:(context:{view:"home" | "transcript"})=>context.view==="transcript"},
  ]}}];
  const content = (view:"home" | "transcript")=><MantineProvider><PluginProvider plugins={plugins} host={host}><SidePanelProvider view={view}><SidePanelToggle/><PluginSidePanel/></SidePanelProvider></PluginProvider></MantineProvider>;
  const rendered = render(content("transcript"));

  fireEvent.click(screen.getByRole("button",{name:"Toggle side panel"}));
  expect(screen.getByText("Transcript content")).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"Expand side panel"}));
  rendered.rerender(content("home"));
  expect(screen.queryByRole("button",{name:"Restore split view"})).toBeNull();
  expect(screen.queryByRole("button",{name:"Toggle side panel"})).toBeNull();
  expect(screen.queryByText("Transcript content")).toBeNull();
  rendered.rerender(content("transcript"));
  expect(screen.getByRole("button",{name:"Toggle side panel"}).getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByText("Transcript content")).toBeNull();
});
