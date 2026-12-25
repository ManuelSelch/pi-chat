// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BrowserToolbar, type BrowserToolbarProps } from "../BrowserToolbar.js";

let props: BrowserToolbarProps;
const url = "http://localhost:5173/";
beforeEach(() => {
  props = { url, managed: false, deleteDisabled: false, onNavigate: vi.fn(), onReload: vi.fn(), onDelete: vi.fn() };
});
afterEach(cleanup);
function view() { return <MantineProvider env="test"><BrowserToolbar {...props}/></MantineProvider>; }
function open() {
  action("Edit URL…");
  return screen.getByRole<HTMLInputElement>("textbox", { name: "Preview URL" });
}

function action(name: string) {
  const button = screen.getByRole("button", { name: "Preview actions" });
  if (button.getAttribute("aria-expanded") !== "true") fireEvent.click(button);
  fireEvent.click(screen.getByRole("menuitem", { name }));
}

test("reloads, removes and provides a safe external link to the current manual URL", () => {
  render(view());
  expect(screen.queryByRole("textbox")).toBeNull();

  action("Reload");
  action("Remove preview");

  expect(props.onReload).toHaveBeenCalledOnce();
  expect(props.onDelete).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Preview actions" }));
  const link = screen.getByRole("menuitem", { name: "Open externally" });
  expect(link.getAttribute("href")).toBe(url);
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.getAttribute("rel")).toBe("noopener noreferrer");
});

test("focuses and selects the address and submits through the keyboard form", async () => {
  render(view());
  const input = open();
  await waitFor(() => expect(document.activeElement).toBe(input));
  expect(input.selectionStart).toBe(0);
  expect(input.selectionEnd).toBe(url.length);

  fireEvent.change(input, { target: { value: "http://localhost:6000/" } });
  fireEvent.submit(screen.getByRole("form", { name: "Preview navigation" }));

  expect(props.onNavigate).toHaveBeenCalledExactlyOnceWith("http://localhost:6000/");
  await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
});

test("keeps the editor open for invalid input and displays the validation error", () => {
  props.onNavigate = vi.fn(() => { throw new Error("Enter a full http:// or https:// preview URL."); });
  render(view());

  open();
  fireEvent.submit(screen.getByRole("form", { name: "Preview navigation" }));

  expect(screen.getByRole("textbox", { name: "Preview URL" })).toBeTruthy();
  expect(screen.getByText("Enter a full http:// or https:// preview URL.")).toBeTruthy();
});

test("Escape cancels edits and restores focus to the actions button", async () => {
  render(view());
  const input = open();
  await waitFor(() => expect(document.activeElement).toBe(input));

  fireEvent.change(input, { target: { value: "unfinished" } });
  fireEvent.keyDown(input, { key: "Escape" });

  expect(props.onNavigate).not.toHaveBeenCalled();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Preview actions" })));
  expect(open().value).toBe(url);
});

test("outside click cancels edits without navigating", () => {
  render(view());
  const input = open();
  fireEvent.change(input, { target: { value: "unfinished" } });

  fireEvent.mouseDown(document.body);
  fireEvent.mouseUp(document.body);

  expect(props.onNavigate).not.toHaveBeenCalled();
  expect(open().value).toBe(url);
});

test("managed previews can stop but cannot edit their addresses", () => {
  props = { ...props, managed: true, onNavigate: undefined };
  render(view());

  fireEvent.click(screen.getByRole("button", { name: "Preview actions" }));
  expect(screen.queryByRole("menuitem", { name: "Edit URL…" })).toBeNull();
  action("Stop preview");

  expect(props.onDelete).toHaveBeenCalledOnce();
});
