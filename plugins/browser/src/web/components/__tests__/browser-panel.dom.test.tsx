// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { BrowserPanel } from "../BrowserPanel.js";

afterEach(cleanup);

test("embeds the submitted URL with the existing sandbox, permissions and referrer policy", () => {
  render(<BrowserPanel name="Web app" url="http://localhost:5173/" frameKey="one" active/>);

  const frame = screen.getByTitle("Web app");
  expect(frame.getAttribute("src")).toBe("http://localhost:5173/");
  expect(frame.getAttribute("sandbox")).toBe("allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads");
  expect(frame.getAttribute("allow")).toBe("clipboard-write");
  expect(frame.getAttribute("referrerpolicy")).toBe("no-referrer");
});
