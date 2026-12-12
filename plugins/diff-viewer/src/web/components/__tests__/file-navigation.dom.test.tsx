// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FileNavigation } from "../FileNavigation.js";

afterEach(()=>{cleanup();vi.useRealTimers();});

it("groups files by kind with compact folders and no Files header",()=>{
  const files = ["src/checkout/Pay.tsx","src/checkout/__tests__/Pay.test.tsx","docs/checkout.md","package.json"].map(path=>({path,status:"M" as const,binary:false,patch:"",added:0,removed:0}));
  render(<MantineProvider><FileNavigation organization="categories" onOrganizationChange={vi.fn()} files={files} selected={files[0]!.path} onSelect={vi.fn()}/></MantineProvider>);
  const nav = screen.getByRole("navigation",{name:"Changed files"});

  expect(within(nav).getByRole("button",{name:"Source"}).getAttribute("aria-expanded")).toBe("true");
  expect(within(nav).getByRole("button",{name:"Tests"}).getAttribute("aria-expanded")).toBe("false");
  expect(within(nav).getByRole("button",{name:"Docs"}).getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(within(nav).getByRole("button",{name:"Tests"}));
  expect(within(nav).getByText("src/checkout")).toBeTruthy();
  expect(within(nav).queryByText("Files")).toBeNull();

  fireEvent.click(within(nav).getByRole("button",{name:"Source"}));

  expect(within(nav).queryByRole("button",{name:"src/checkout/Pay.tsx"})).toBeNull();
  expect(within(nav).getByRole("button",{name:"src/checkout/__tests__/Pay.test.tsx"})).toBeTruthy();

  fireEvent.click(within(nav).getByRole("button",{name:"Source"}));
  fireEvent.click(within(nav).getByRole("button",{name:"Folder src/checkout"}));

  expect(within(nav).queryByRole("button",{name:"src/checkout/Pay.tsx"})).toBeNull();
});

it("starts with Config collapsed and reveals its files on expansion",()=>{
  const path = "package.json";
  render(<MantineProvider><FileNavigation organization="categories" onOrganizationChange={vi.fn()} files={[{path,status:"M",binary:false,patch:"",added:1,removed:0}]} selected={path} onSelect={vi.fn()}/></MantineProvider>);
  const config = screen.getByRole("button",{name:"Config"});

  expect(config.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("button",{name:path})).toBeNull();

  fireEvent.click(config);

  expect(config.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByRole("button",{name:path})).toBeTruthy();
});

it("shows file and aggregated folder LOC counts even when folders collapse",()=>{
  const files = [
    {path:"src/cart/pay.ts",status:"M" as const,binary:false,patch:"",added:84,removed:26},
    {path:"src/cart/refund.ts",status:"D" as const,binary:false,patch:"",added:0,removed:8},
  ];
  render(<MantineProvider><FileNavigation organization="categories" onOrganizationChange={vi.fn()} files={files} selected={files[0]!.path} onSelect={vi.fn()}/></MantineProvider>);
  const folder = screen.getByRole("button",{name:"Folder src/cart"});
  const row = screen.getByRole("button",{name:files[0]!.path});

  expect(within(row).getByText("+84")).toBeTruthy();
  expect(within(row).getByText("−26")).toBeTruthy();
  expect(within(folder).getByText("+84")).toBeTruthy();
  expect(within(folder).getByText("−34")).toBeTruthy();
  expect(within(screen.getByRole("button",{name:"Source"})).getByText("−34")).toBeTruthy();

  fireEvent.click(folder);

  expect(screen.queryByRole("button",{name:files[0]!.path})).toBeNull();
  expect(within(folder).getByText("−34")).toBeTruthy();
});

it("aggregates across categories in Folders view and preserves filtered totals",()=>{
  const files = [
    {path:"src/cart/pay.ts",status:"M" as const,binary:false,patch:"",added:84,removed:26},
    {path:"src/cart/pay.test.ts",status:"A" as const,binary:false,patch:"",added:128,removed:4},
  ];
  const view=render(<MantineProvider><FileNavigation organization="folders" onOrganizationChange={vi.fn()} files={files} selected={files[0]!.path} onSelect={vi.fn()}/></MantineProvider>);
  const folder=screen.getByRole("button",{name:"Folder src/cart"});

  expect(within(folder).getByText("+212")).toBeTruthy();
  expect(within(folder).getByText("−30")).toBeTruthy();
  expect(screen.getByRole("button",{name:files[1]!.path})).toBeTruthy();

  view.rerender(<MantineProvider><FileNavigation organization="folders" onOrganizationChange={vi.fn()} files={files.slice(1)} selected={files[1]!.path} onSelect={vi.fn()}/></MantineProvider>);

  expect(within(screen.getByRole("button",{name:"Folder src/cart"})).getByText("+128")).toBeTruthy();
  expect(screen.queryByRole("button",{name:files[0]!.path})).toBeNull();
});

it("keeps full paths accessible without hover tooltips",async()=>{
  vi.useFakeTimers();
  const select = vi.fn();
  const path = "src/deeply/nested/file.ts";
  render(<MantineProvider><FileNavigation organization="categories" onOrganizationChange={vi.fn()} files={[{path,status:"M",binary:false,patch:"",added:0,removed:0}]} selected={path} onSelect={select}/></MantineProvider>);
  const button = screen.getByRole("button",{name:path});

  fireEvent.mouseEnter(button);
  await act(async()=>{await vi.advanceTimersByTimeAsync(1000);});

  expect(screen.queryByRole("tooltip")).toBeNull();
  expect(button.hasAttribute("title")).toBe(false);
  expect(screen.getByText("file.ts")).toBeTruthy();

  fireEvent.click(button);

  expect(select).toHaveBeenCalledWith(path);
});
