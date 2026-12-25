// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ConfirmDialogProvider } from "../../components/confirm/ConfirmDialogProvider.js";
import { SessionDraftProvider, useSessionDrafts } from "../../features/sessions/drafts/stores/SessionDraftProvider.js";
import { loadServers, type SavedServers } from "../../features/settings/server/lib/servers-store.js";
import { ServerProfilesProvider, useServerProfiles } from "../ServerProfilesContext.js";
import { WorkspaceServerMenu } from "../components/WorkspaceServerMenu.js";

const local = { name: "This Mac", remote: false };
const origin = "https://linux.example";
beforeEach(() => localStorage.clear());
afterEach(cleanup);

function MenuAndDraft() {
  const profiles = useServerProfiles()!;
  const draft = useSessionDrafts("session");
  return <>
    <label>Draft<input value={draft.input} onChange={event => draft.setInput(event.currentTarget.value)} /></label>
    <WorkspaceServerMenu profiles={profiles} status="connected" dismissDrawer={() => {}} />
  </>;
}
function start(servers: SavedServers) {
  const reload = vi.fn();
  render(<MantineProvider><ConfirmDialogProvider><SessionDraftProvider>
    <ServerProfilesProvider servers={servers} local={local} reload={reload}><MenuAndDraft /></ServerProfilesProvider>
  </SessionDraftProvider></ConfirmDialogProvider></MantineProvider>);
  return reload;
}

it("adds a named server from the switcher and reloads into that host", async () => {
  const reload = start({ profiles: [], selected: null });
  fireEvent.click(screen.getByRole("button", { name: /switch server, this mac/i }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Add server…" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Add server" }));
  fireEvent.change(dialog.getByRole("textbox", { name: "Name" }), { target: { value: "Linux Box" } });
  fireEvent.change(dialog.getByRole("textbox", { name: "Pi Chat URL" }), { target: { value: origin } });
  fireEvent.click(dialog.getByRole("button", { name: "Connect" }));
  expect(reload).toHaveBeenCalledOnce();
  expect(loadServers("http:")).toEqual({ profiles: [{ origin, name: "Linux Box" }], selected: origin });
});

it("keeps the active server and draft if the user cancels a switch", async () => {
  const selected = { profiles: [{ origin, name: "Linux Box" }], selected: origin };
  const reload = start(selected);
  fireEvent.change(screen.getByRole("textbox", { name: "Draft" }), { target: { value: "Unsent" } });
  fireEvent.click(screen.getByRole("button", { name: /switch server, linux box/i }));
  expect((await screen.findByRole("menuitem", { name: "Linux Box" })).getAttribute("aria-current")).toBe("true");
  fireEvent.click(screen.getByRole("menuitem", { name: "This Mac" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Switch servers?" }));
  fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));
  expect(reload).not.toHaveBeenCalled();
  expect((screen.getByRole("textbox", { name: "Draft" }) as HTMLInputElement).value).toBe("Unsent");
});
