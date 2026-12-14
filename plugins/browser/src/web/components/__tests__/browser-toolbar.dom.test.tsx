// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BrowserToolbar, type BrowserToolbarProps } from "../BrowserToolbar.js";

let props: BrowserToolbarProps;
beforeEach(() => {
  props = { preview: { address: "http://localhost:5173/", url: "http://localhost:5173/", revision: 1, error: null },
    onAddressChange: vi.fn(), onNavigate: vi.fn(() => true), onReload: vi.fn(),
    RefreshAction: ({ label, disabled, onRefresh }) => <button aria-label={label} disabled={disabled} onClick={onRefresh}/> };
});
afterEach(cleanup);
function view() { return <MantineProvider env="test"><BrowserToolbar {...props}/></MantineProvider>; }
function open() {
  const globe = screen.getByRole("button", { name: "Edit preview URL" });
  globe.focus();
  fireEvent.click(globe);
}

test("only shows globe and reload, with the address hidden until requested", () => {
  render(view());

  expect(screen.queryAllByRole("button")).toHaveLength(2);
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("link")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Reload preview" }));
  expect(props.onReload).toHaveBeenCalledOnce();
});

test("focuses and selects the address and submits through the keyboard form", async () => {
  render(view());
  open();

  const input = screen.getByRole("textbox", { name: "Preview URL" }) as HTMLInputElement;
  await waitFor(() => expect(document.activeElement).toBe(input));
  expect(input.selectionStart).toBe(0);
  expect(input.selectionEnd).toBe(props.preview.address.length);

  fireEvent.change(input, { target: { value: "http://localhost:6000/" } });
  expect(props.onAddressChange).toHaveBeenCalledWith("http://localhost:6000/");
  fireEvent.submit(screen.getByRole("form", { name: "Preview navigation" }));

  expect(props.onNavigate).toHaveBeenCalledOnce();
  await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
});

test("keeps the editor open for invalid input and displays the validation error", () => {
  props.onNavigate = vi.fn(() => false);
  const rendered = render(view());
  open();
  fireEvent.submit(screen.getByRole("form", { name: "Preview navigation" }));
  props = { ...props, preview: { ...props.preview, error: "Enter a full http:// or https:// preview URL." } };
  rendered.rerender(view());

  expect(screen.getByRole("textbox", { name: "Preview URL" })).toBeTruthy();
  expect(screen.getByText(props.preview.error!)).toBeTruthy();
});

test("Escape cancels edits and restores focus to the globe", async () => {
  render(view());
  open();
  const input = screen.getByRole("textbox", { name: "Preview URL" });
  await waitFor(() => expect(document.activeElement).toBe(input));
  fireEvent.change(input, { target: { value: "unfinished" } });
  fireEvent.keyDown(input, { key: "Escape" });

  expect(props.onAddressChange).toHaveBeenLastCalledWith("http://localhost:5173/");
  expect(props.onNavigate).not.toHaveBeenCalled();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Edit preview URL" })));
});

test("outside click cancels edits without navigating", () => {
  render(view());
  open();
  fireEvent.mouseDown(document.body);
  fireEvent.mouseUp(document.body);

  expect(props.onAddressChange).toHaveBeenLastCalledWith("http://localhost:5173/");
  expect(props.onNavigate).not.toHaveBeenCalled();
});

test("a second globe click dismisses the editor and an empty preview disables reload", () => {
  props.preview = { address: "", url: null, revision: 0, error: null };
  render(view());

  expect((screen.getByRole("button", { name: "Reload preview" }) as HTMLButtonElement).disabled).toBe(true);
  open();
  open();
  expect(props.onAddressChange).toHaveBeenCalledWith("");
});
