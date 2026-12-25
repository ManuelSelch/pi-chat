// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ConfirmDialogProvider } from "../../components/confirm/ConfirmDialogProvider.js";
import { SessionDraftProvider, useSessionDrafts } from "../../features/sessions/drafts/stores/SessionDraftProvider.js";
import { loadWorkspaceTarget, saveWorkspaceTarget } from "../../features/settings/server/lib/workspace-target.js";
import { useWorkspaceConnectionController, WorkspaceTargetContext } from "../WorkspaceConnectionContext.js";

const endpoint = "wss://linux.example/ws";
beforeEach(() => localStorage.clear());
afterEach(cleanup);

function Recovery({ reload, pluginDrafts }: { reload(): void; pluginDrafts: boolean }) {
  const connection = useWorkspaceConnectionController(() => pluginDrafts, reload);
  const draft = useSessionDrafts("session");
  return <>
    <label>Draft<input value={draft.input} onChange={event => draft.setInput(event.currentTarget.value)} /></label>
    <button onClick={() => { void connection?.capability.select(null); }}>Return to the original workspace</button>
  </>;
}

function start(pluginDrafts = false) {
  saveWorkspaceTarget(endpoint, window.location.protocol);
  const target = loadWorkspaceTarget();
  const reload = vi.fn();
  render(<MantineProvider><ConfirmDialogProvider><SessionDraftProvider>
    <WorkspaceTargetContext.Provider value={target}><Recovery reload={reload} pluginDrafts={pluginDrafts} /></WorkspaceTargetContext.Provider>
  </SessionDraftProvider></ConfirmDialogProvider></MantineProvider>);
  return { reload, target };
}

function returnHome() {
  fireEvent.click(screen.getByRole("button", { name: "Return to the original workspace" }));
}

it("returns to the original workspace without a feature plugin", async () => {
  const { reload, target } = start();
  returnHome();
  await waitFor(() => expect(reload).toHaveBeenCalledOnce());
  expect(loadWorkspaceTarget().active.endpoint).toBe(target.base.endpoint);
});

it("keeps the active endpoint and draft if the user cancels", async () => {
  const { reload } = start();
  fireEvent.change(screen.getByRole("textbox", { name: "Draft" }), { target: { value: "Unsent" } });
  returnHome();
  const dialog = within(await screen.findByRole("dialog", { name: "Switch servers?" }));
  fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));
  expect(reload).not.toHaveBeenCalled();
  expect(loadWorkspaceTarget().active.endpoint).toBe(endpoint);
  expect((screen.getByRole("textbox", { name: "Draft" }) as HTMLInputElement).value).toBe("Unsent");
});

it("asks before returning when a plugin owns a draft", async () => {
  const { reload, target } = start(true);
  returnHome();
  const dialog = within(await screen.findByRole("dialog", { name: "Switch servers?" }));
  expect(reload).not.toHaveBeenCalled();
  fireEvent.click(dialog.getByRole("button", { name: "Continue" }));
  await waitFor(() => expect(reload).toHaveBeenCalledOnce());
  expect(loadWorkspaceTarget().active.endpoint).toBe(target.base.endpoint);
});
