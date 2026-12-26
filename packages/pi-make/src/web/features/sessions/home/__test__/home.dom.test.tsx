// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Home } from "../components/Home.js";

afterEach(cleanup);

it.each([false, true])("shows the Home masthead with and without activity (%s)", hasActivity => {
  render(<MantineProvider><Home>{hasActivity && <section aria-label="Ready">Ready conversations</section>}</Home></MantineProvider>);
  const home = screen.getByRole("region", { name: "Session activity" });
  expect(home.contains(screen.getByRole("heading", { level: 1, name: "Let’s cook" }))).toBe(true);
  expect(home.contains(screen.getByRole("img", { name: "Pi Make" }))).toBe(true);
  expect(Boolean(screen.queryByRole("region", { name: "Ready" }))).toBe(hasActivity);
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("button", { name: "New session" })).toBeNull();
});

it("retains plugin Home commands without a generic session action", () => {
  const run = vi.fn();
  render(<MantineProvider><Home commands={[{
    id: "worktrees.create", name: "New worktree", description: "Open the worktree launcher", placements: ["home"], run,
  }]} /></MantineProvider>);

  fireEvent.click(screen.getByRole("button", { name: "New worktree" }));
  expect(run).toHaveBeenCalledOnce();
  expect(screen.queryByRole("button", { name: "New session" })).toBeNull();
});
