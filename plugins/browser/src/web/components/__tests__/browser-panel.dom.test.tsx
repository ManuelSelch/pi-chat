// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { BrowserPanel, type BrowserPanelProps } from "../BrowserPanel.js";

let props: BrowserPanelProps;
beforeEach(() => { props = { url: null, frameKey: "one" }; });
afterEach(cleanup);

function view() {
  return <MantineProvider><BrowserPanel {...props}/></MantineProvider>;
}

test("offers an empty session preview without duplicating header controls", () => {
  render(view());

  expect(screen.getByText("Preview this session’s app")).toBeTruthy();
  expect(screen.queryByLabelText("Session preview")).toBeNull();
  expect(screen.queryByRole("textbox", { name: "Preview URL" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Go" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Clear preview" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Open preview externally" })).toBeNull();
});

test("embeds the submitted URL with scripts, forms, storage and clipboard support", () => {
  props.url = "http://localhost:5173/";
  const rendered = render(view());
  const frame = screen.getByLabelText("Session preview");
  expect(frame.hasAttribute("title")).toBe(false);

  expect(frame.getAttribute("src")).toBe("http://localhost:5173/");
  expect(frame.getAttribute("sandbox")).toBe("allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads");
  expect(frame.getAttribute("allow")).toBe("clipboard-write");
  expect(frame.getAttribute("referrerpolicy")).toBe("no-referrer");

  rendered.rerender(view());
  expect(screen.getByLabelText("Session preview")).toBe(frame);

  props = { ...props, frameKey: "two" };
  rendered.rerender(view());
  expect(screen.getByLabelText("Session preview")).not.toBe(frame);
});
