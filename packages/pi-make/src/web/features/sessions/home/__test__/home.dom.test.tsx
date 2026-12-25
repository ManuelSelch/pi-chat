// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { Home } from "../components/Home.js";

afterEach(cleanup);

it("shows activity without a page heading or inline search", () => {
  render(<MantineProvider><Home><section aria-label="Ready">Ready conversations</section></Home></MantineProvider>);
  expect(screen.getByRole("region", { name: "Session activity" }).contains(screen.getByRole("region", { name: "Ready" }))).toBe(true);
  expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
});
