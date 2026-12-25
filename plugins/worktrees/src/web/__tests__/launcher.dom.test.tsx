// @vitest-environment jsdom
import "./setup.js";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import type { PiClient } from "@manuelselch/pi-sdk";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { afterEach, expect, test, vi } from "vitest";
import { WorktreeLauncher } from "../components/WorktreeLauncher.js";

afterEach(cleanup);

test("searches beyond recent repositories, preserves the branch and only retries session setup", async () => {
  const projects = Array.from({ length: 28 }, (_, i) => ({ exists: true, repositoryPath: `/project-${i}`, path: `/project-${i}`, repositoryName: `Project ${i}`, modified: 100 - i }));
  const add = vi.fn(async () => ({ ok: true, value: { projectPath: "/checkout" } }));
  const context = vi.fn(async ({ projectPath }: { projectPath: string }) => ({ ok: true, value: {
    repositoryPath: projectPath, repositoryName: projectPath, defaultBase: projectPath === "/project-24" ? "refs/heads/trunk" : "refs/heads/main", local: ["refs/heads/main", "refs/heads/trunk"], remote: [],
  } }));
  const client = { getState: () => ({ catalogue: { projects } }), plugin: () => ({ "launch-context": context, "add-checkout": add }) } as unknown as PiClient;
  const host: PluginUIHost = { connected: true, activeSessionId: null, sessions: [], request: invoke => invoke(client), focusSession: vi.fn(), focusComposer: vi.fn(), openQuickSwitcher: vi.fn(),
    createSession: vi.fn<PluginUIHost["createSession"]>().mockRejectedValueOnce(new Error("Session setup failed.")).mockResolvedValue("target"),
    useOverlayFocus: () => ({ returnFocus: false, onExitTransitionEnd: vi.fn() }),
  };
  const done = vi.fn();
  render(<MantineProvider><WorktreeLauncher host={host} onClose={vi.fn()} onDone={done}/></MantineProvider>);
  await screen.findByRole("button", { name: /Base branch main/ });
  fireEvent.change(screen.getByRole("textbox", { name: "Branch name" }), { target: { value: "feat/launcher" } });
  fireEvent.click(screen.getByRole("button", { name: "Choose repository" }));
  const search = screen.getByRole("combobox", { name: "Search repositories" });
  expect(screen.getByRole("option", { name: "Project 24", exact: true }).textContent).toBe("Project 24");
  fireEvent.change(search, { target: { value: "/project-24" } });
  expect(screen.getByText("No matches")).toBeTruthy();
  fireEvent.change(search, { target: { value: "project 24" } });
  fireEvent.keyDown(search, { key: "Enter" });
  await screen.findByRole("button", { name: /Base branch trunk/ });
  expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Branch name" }).value).toBe("feat/launcher");
  fireEvent.click(screen.getByRole("button", { name: "Create & open" }));
  await screen.findByText("Session setup failed.");
  fireEvent.click(screen.getByRole("button", { name: "Retry opening" }));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  expect(add).toHaveBeenCalledExactlyOnceWith({ projectPath: "/project-24", branch: "feat/launcher", base: "refs/heads/trunk" });
  expect(host.createSession).toHaveBeenCalledTimes(2);
});
