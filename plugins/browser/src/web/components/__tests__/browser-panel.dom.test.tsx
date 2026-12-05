// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BrowserPanel, type BrowserPanelProps } from "../BrowserPanel.js";

let props: BrowserPanelProps;
beforeEach(() => {
  props = {
    preview: { address: "", url: null, revision: 0, error: null }, frameKey: "one",
    onAddressChange: vi.fn(), onNavigate: vi.fn(), onReload: vi.fn(), onClear: vi.fn(),
  };
});
afterEach(cleanup);

function view() {
  return <MantineProvider><BrowserPanel {...props}/></MantineProvider>;
}

test("offers an empty session preview and keyboard form navigation", () => {
  render(view());
  expect(screen.getByText("Preview this session’s app")).toBeTruthy();
  expect(screen.queryByTitle("Session preview")).toBeNull();
  expect((screen.getByRole("button", { name: "Reload preview" }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole("link", { name: "Open preview externally" })).toBeNull();

  fireEvent.change(screen.getByRole("textbox", { name: "Preview URL" }), { target: { value: "http://localhost:5173" } });
  expect(props.onAddressChange).toHaveBeenCalledWith("http://localhost:5173");
  fireEvent.submit(screen.getByRole("form", { name: "Preview navigation" }));
  expect(props.onNavigate).toHaveBeenCalledOnce();
});

test("embeds the submitted URL with scripts, forms, storage and clipboard support", () => {
  props.preview = { address: "unsubmitted draft", url: "http://localhost:5173/", revision: 1, error: null };
  const rendered = render(view());
  const frame = screen.getByTitle("Session preview");
  expect(frame.getAttribute("src")).toBe("http://localhost:5173/");
  expect(frame.getAttribute("sandbox")).toBe("allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads");
  expect(frame.getAttribute("allow")).toBe("clipboard-write");
  expect(frame.getAttribute("referrerpolicy")).toBe("no-referrer");
  const link = screen.getByRole("link", { name: "Open preview externally" });
  expect(link.getAttribute("href")).toBe("http://localhost:5173/");
  expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  expect(link.getAttribute("target")).toBe("_blank");

  fireEvent.click(screen.getByRole("button", { name: "Reload preview" }));
  fireEvent.click(screen.getByRole("button", { name: "Clear preview" }));
  expect(props.onReload).toHaveBeenCalledOnce();
  expect(props.onClear).toHaveBeenCalledOnce();

  props = { ...props, preview: { ...props.preview, address: "another draft" } };
  rendered.rerender(view());
  expect(screen.getByTitle("Session preview")).toBe(frame);

  props = { ...props, frameKey: "two" };
  rendered.rerender(view());
  expect(screen.getByTitle("Session preview")).not.toBe(frame);
});

test("shows validation errors without persistent footer guidance", () => {
  props.preview.error = "Enter a full http:// or https:// preview URL.";
  render(view());
  expect(screen.getByText(props.preview.error)).toBeTruthy();
  expect(screen.queryByText(/Trusted previews only/)).toBeNull();
  expect(screen.queryByText(/If embedding is blocked/)).toBeNull();
  expect(screen.queryByText(/Run Agentation inside the preview app/)).toBeNull();
});
