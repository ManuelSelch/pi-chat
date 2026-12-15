// @vitest-environment jsdom
import {MantineProvider} from "@mantine/core";
import {act,render,screen,fireEvent,cleanup} from "@testing-library/react";
import {afterEach,expect,it,vi} from "vitest";
import {FileTree} from "../FileTree.js";
import {ReviewFooter} from "../ReviewFooter.js";
afterEach(()=>{cleanup();vi.useRealTimers();});
it("renders named folder/file controls and selected state without a path input",()=>{
  const onSelect=vi.fn(),onToggle=vi.fn();
  render(<MantineProvider><FileTree directories={{"":[{name:"src",path:"src",kind:"directory"}],src:[{name:"one.ts",path:"src/one.ts",kind:"file"}]}} expanded={["src"]} selected="src/one.ts" loading={{}} errors={{}} onSelect={onSelect} onToggle={onToggle} onRetry={vi.fn()}/></MantineProvider>);
  const navigation=screen.getByRole("navigation",{name:"Project files"});
  expect(navigation.tabIndex).toBe(-1);
  navigation.focus();
  expect(document.activeElement).toBe(navigation);
  expect(screen.getByRole("button",{name:"src"}).tabIndex).toBe(0);
  expect(screen.getByRole("button",{name:"src"}).getAttribute("aria-expanded")).toBe("true");
  const file=screen.getByRole("button",{name:"src/one.ts"});
  expect(file.getAttribute("aria-current")).toBe("page");
  fireEvent.click(file);
  fireEvent.click(screen.getByRole("button",{name:"src"}));
  expect(onSelect).toHaveBeenCalledWith("src/one.ts");
  expect(onToggle).toHaveBeenCalledWith("src");
  expect(screen.queryByRole("textbox")).toBeNull();
});
it("keeps full paths accessible without folder or file hover tooltips",async()=>{
  vi.useFakeTimers();
  render(<MantineProvider><FileTree directories={{"":[{name:"src",path:"src",kind:"directory"}],src:[{name:"one.ts",path:"src/one.ts",kind:"file"}]}} expanded={["src"]} selected="src/one.ts" loading={{}} errors={{}} onSelect={vi.fn()} onToggle={vi.fn()} onRetry={vi.fn()}/></MantineProvider>);

  for(const path of ["src","src/one.ts"]) {
    const row=screen.getByRole("button",{name:path});
    fireEvent.mouseEnter(row);
    await act(async()=>{await vi.advanceTimersByTimeAsync(1000);});

    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(row.hasAttribute("title")).toBe(false);
    fireEvent.mouseLeave(row);
  }
});

it("distinguishes folders from each file kind with icons as well as color",()=>{
  render(<MantineProvider><FileTree directories={{"":[
    {name:"src",path:"src",kind:"directory"},
    {name:"tests",path:"tests",kind:"directory"},
    {name:"docs",path:"docs",kind:"directory"},
    {name:"README.md",path:"README.md",kind:"file"},
    {name:"main.test.ts",path:"main.test.ts",kind:"file"},
  ],src:[{name:"main.ts",path:"src/main.ts",kind:"file"}]}} expanded={["src"]} selected={null} loading={{}} errors={{}} onSelect={vi.fn()} onToggle={vi.fn()} onRetry={vi.fn()}/></MantineProvider>);

  expect(screen.getByRole("button",{name:"src"}).querySelector(".tabler-icon-folder-open")).not.toBeNull();
  expect(screen.getByRole("button",{name:"tests"}).querySelector(".tabler-icon-folder")).not.toBeNull();
  expect(screen.getByRole("button",{name:"docs"}).querySelector(".tabler-icon-folder")).not.toBeNull();
  expect(screen.getByRole("button",{name:"src/main.ts"}).querySelector(".tabler-icon-code")).not.toBeNull();
  expect(screen.getByRole("button",{name:"README.md"}).querySelector(".tabler-icon-book")).not.toBeNull();
  expect(screen.getByRole("button",{name:"main.test.ts"}).querySelector(".tabler-icon-test-pipe")).not.toBeNull();
});

it("offers directory retry and clear loading/empty states",()=>{
  const onRetry=vi.fn();
  const props={directories:{},expanded:[],selected:null,loading:{},errors:{"directory:":"Cannot read"},onSelect:vi.fn(),onToggle:vi.fn(),onRetry};
  const view=render(<MantineProvider><FileTree {...props}/></MantineProvider>);
  fireEvent.click(screen.getByRole("button",{name:"Retry"}));
  expect(onRetry).toHaveBeenCalledWith("");
  view.rerender(<MantineProvider><FileTree {...props} errors={{}} loading={{"directory:":true}}/></MantineProvider>);
  expect(screen.getByRole("status").textContent).toContain("Loading");
  view.rerender(<MantineProvider><FileTree {...props} errors={{}}/></MantineProvider>);
  expect(screen.getByText("Empty folder")).toBeTruthy();
});
it("keeps stale comments removable and locks sending while unavailable",()=>{
  const comment={id:"one",path:"src/one.ts",line:1,hash:"old",excerpt:"code",body:"Fix"};
  const onRemove=vi.fn();
  render(<MantineProvider><ReviewFooter comments={[comment]} stale={[comment]} error="Unconfirmed" sending={false} canSend={false} waiting={false} onSend={vi.fn()} onRemove={onRemove}/></MantineProvider>);
  expect(screen.getByRole("button",{name:"Send comments"}).hasAttribute("disabled")).toBe(true);
  expect(screen.getByText("Unconfirmed")).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"Delete"}));
  expect(onRemove).toHaveBeenCalledWith("one");
});
