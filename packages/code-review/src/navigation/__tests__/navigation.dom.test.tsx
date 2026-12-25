// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { act, render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FileIdentity } from "../FileIdentity.js";
import { FileKindIcon, FileTreeRow } from "../FileTreeRow.js";

afterEach(cleanup);

it("keeps filename and parent directory distinct, including root files",()=>{
  const view=render(<MantineProvider><FileIdentity path="src/deep/main.ts"/></MantineProvider>);

  expect(screen.getByText("main.ts")).toBeTruthy();
  expect(screen.getByText("src/deep")).toBeTruthy();

  view.rerender(<MantineProvider><FileIdentity path="README.md"/></MantineProvider>);

  expect(screen.getByText("README.md")).toBeTruthy();
  expect(screen.queryByText("Project root")).toBeNull();
});

it("keeps the path inline without a tooltip on hover",()=>{
  vi.useFakeTimers();
  try {
    render(<MantineProvider env="test"><FileIdentity path="src/deep/main.ts"/></MantineProvider>);
    const identity=screen.getByText("main.ts").parentElement!;

    fireEvent.mouseEnter(identity);
    act(()=>{vi.advanceTimersByTime(600);});

    expect(screen.getByText("src/deep")).toBeTruthy();
    expect(screen.queryByRole("tooltip")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it("keeps selection, folder expansion, trailing status and callbacks accessible",()=>{
  const select=vi.fn();
  const view=render(<MantineProvider><FileTreeRow path="src/main.ts" name="main.ts" selected icon={<FileKindIcon kind="Source"/>} trailing={<span>M</span>} onClick={select}/></MantineProvider>);
  const row=screen.getByRole("button",{name:"src/main.ts"});

  expect(row.getAttribute("aria-current")).toBe("page");
  expect(row.getAttribute("aria-pressed")).toBe("true");
  expect(row.hasAttribute("aria-expanded")).toBe(false);
  expect(screen.getByText("M")).toBeTruthy();
  fireEvent.click(row);
  expect(select).toHaveBeenCalledOnce();

  view.rerender(<MantineProvider><FileTreeRow path="src" name="src" expanded={false} icon={<FileKindIcon kind="Source"/>} onClick={select}/></MantineProvider>);

  expect(screen.getByRole("button",{name:"src"}).getAttribute("aria-expanded")).toBe("false");
  expect(screen.getByRole("button",{name:"src"}).hasAttribute("aria-pressed")).toBe(false);
});
