// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FileExplorer } from "../FileExplorer.js";
import { FileOrganizationControl } from "../FileOrganizationControl.js";
afterEach(cleanup);
const files=["src/main.ts","src/__tests__/main.test.ts","docs/guide.md","package.json"].map(path=>({path}));

it("collapses Tests and Docs by default without losing their counts or selected path",()=>{
  render(<MantineProvider><FileExplorer files={files} organization="categories" label="Project files" selected="src/__tests__/main.test.ts" onSelect={vi.fn()}/></MantineProvider>);

  const navigation=screen.getByRole("navigation",{name:"Project files"});
  expect(navigation.tabIndex).toBe(-1);
  navigation.focus();
  expect(document.activeElement).toBe(navigation);
  expect(screen.getByRole("button",{name:"Tests"}).tabIndex).toBe(0);
  expect(screen.getByRole("button",{name:"Tests"}).getAttribute("aria-expanded")).toBe("false");
  expect(screen.getByRole("button",{name:"Docs"}).getAttribute("aria-expanded")).toBe("false");
  expect(screen.getByRole("button",{name:"Source"}).getAttribute("aria-expanded")).toBe("true");
  expect(screen.queryByRole("button",{name:"src/__tests__/main.test.ts"})).toBeNull();

  fireEvent.click(screen.getByRole("button",{name:"Tests"}));

  expect(screen.getByRole("button",{name:"src/__tests__/main.test.ts"}).getAttribute("aria-current")).toBe("page");
});

it("retains independent folder and category expansion when switching organization",()=>{
  const select=vi.fn();
  const view=render(<MantineProvider><FileExplorer files={files} organization="categories" label="Project files" selected="src/main.ts" onSelect={select}/></MantineProvider>);
  fireEvent.click(screen.getByRole("button",{name:"Tests"}));

  view.rerender(<MantineProvider><FileExplorer files={files} organization="folders" label="Project files" selected="src/main.ts" onSelect={select}/></MantineProvider>);

  expect(screen.queryByRole("button",{name:"Source"})).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"src/main.ts"}));
  expect(select).toHaveBeenCalledWith("src/main.ts");

  view.rerender(<MantineProvider><FileExplorer files={files} organization="categories" label="Project files" selected="src/main.ts" onSelect={select}/></MantineProvider>);

  expect(screen.getByRole("button",{name:"Tests"}).getAttribute("aria-expanded")).toBe("true");
});

it("offers accessible icon-only controls without tooltips",()=>{
  const change=vi.fn();
  render(<MantineProvider><FileOrganizationControl value="folders" onChange={change}/></MantineProvider>);

  fireEvent.click(screen.getByRole("radio",{name:"Categories"}));

  expect(change).toHaveBeenCalledWith("categories");
  expect(screen.getByRole("radio",{name:"Folders"})).toBeTruthy();
  expect(screen.queryByRole("tooltip")).toBeNull();
});
