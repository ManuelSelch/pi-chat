// @vitest-environment jsdom
import {useCallback, useState, type ReactNode} from "react";
import {act, cleanup, fireEvent, render, screen} from "@testing-library/react";
import {afterEach, expect, it, vi} from "vitest";
import {MantineProvider} from "@mantine/core";
import type {PluginFileLink, PluginUI} from "@manuelselch/pi-sdk/plugins";
import {PluginProvider} from "../PluginProvider.js";
import {SidePanelProvider, SidePanelToggle, PluginSidePanel} from "../SidePanelProvider.js";
import {PluginFileActionsProvider} from "../PluginFileActionsProvider.js";
import {useFileAction} from "../../../features/chat/markdown/stores/FileActions.js";
import {host} from "./plugin-fixture.js";

afterEach(cleanup);
const navigate=vi.fn();
const ui:PluginUI<ReactNode>={
  Provider:({children})=>children,
  useFileLink:({openPanel})=>{
    const [,setRevision]=useState(0);
    return useCallback(async(link:PluginFileLink)=>{
      if(!openPanel("example.files")) throw new Error("Files unavailable");
      navigate(link);setRevision(value=>value+1);
    },[openPanel]);
  },
  contributions:[
    {id:"example.other",placement:"side-panel",label:"Other",Icon:()=>null,Component:()=> <div>Other panel</div>},
    {id:"example.files",placement:"side-panel",label:"Files",Icon:()=>null,Component:()=> <div>File content</div>},
  ],
};
function Link() {
  const open=useFileAction();
  return <button onClick={()=>open("one","src/main.ts",42,45)}>Open linked file</button>;
}
function content(enabled=true) {
  return <MantineProvider><PluginProvider plugins={enabled ? [{id:"example",ui}] : []} host={host}><SidePanelProvider view="transcript"><PluginFileActionsProvider>
    <SidePanelToggle/><Link/><PluginSidePanel/>
  </PluginFileActionsProvider></SidePanelProvider></PluginProvider></MantineProvider>;
}
it("opens a contributed panel through a generic plugin file action and retains expanded layout",async()=>{
  navigate.mockClear();
  render(content());
  fireEvent.click(screen.getByRole("button",{name:"Toggle side panel"}));
  fireEvent.click(screen.getByRole("button",{name:"Expand side panel"}));

  await act(async()=>fireEvent.click(screen.getByRole("button",{name:"Open linked file"})));

  expect(navigate).toHaveBeenCalledWith({sessionId:"one",path:"src/main.ts",line:42,endLine:45});
  expect(screen.getByRole("tab",{name:"Files"}).getAttribute("aria-selected")).toBe("true");
  expect(screen.getByRole("complementary").getAttribute("data-expanded")).toBe("true");
  expect(screen.getByText("File content")).toBeTruthy();
});
it("reports unavailable file navigation without an OS-opening fallback",async()=>{
  render(content(false));

  await act(async()=>fireEvent.click(screen.getByRole("button",{name:"Open linked file"})));

  expect(screen.getByRole("alert").textContent).toContain("No file viewer is available.");
});
