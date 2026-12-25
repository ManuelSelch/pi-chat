import { Modal } from "@mantine/core";
import { definePlugin, type PluginUI, type PluginUIProviderProps } from "@manuelselch/pi-sdk/plugins";
import { createContext, useContext, useState, type ReactNode } from "react";
import { AddServerForm, ServerPicker } from "./components/ServerPicker.js";
import { addServer, endpointOrigin, loadServers, saveServers, serverEndpoint } from "./lib/servers-store.js";

type Panel = "picker" | "add" | null;
const SavedServersContext = createContext<ReturnType<typeof useSavedServers> | undefined>(undefined);

function useSavedServers(host: PluginUIProviderProps<ReactNode>["host"]) {
  const connection = host.workspaceConnection;
  const [profiles, setProfiles] = useState(() => loadServers(window.location.protocol));
  const [panel, setPanel] = useState<Panel>(null);
  const [error, setError] = useState<string>();
  const open = panel !== null && !!connection;
  const focus = host.useOverlayFocus(open);

  function show(next: Panel) { setError(undefined); setPanel(next); }
  function select(origin: string | null) {
    if (!connection) return;
    show(null);
    void connection.select(origin ? serverEndpoint(origin) : null).catch((failure: unknown) => {
      setError(failure instanceof Error ? failure.message : "Could not switch servers.");
      setPanel("picker");
    });
  }
  function add(name: string, address: string): string | undefined {
    if (!connection) return;
    const profile = addServer(profiles, name, address, window.location.protocol);
    if (typeof profile === "string") return profile;
    if (profile.origin === endpointOrigin(connection.homeEndpoint)) return "This is the original workspace server.";
    const next = [...profiles, profile];
    const failure = saveServers(next);
    if (failure) return failure;
    setProfiles(next);
    select(profile.origin);
  }

  return { connection, profiles, activeEndpoint: host.serverEndpoint, panel, open, focus, error, show, select, add };
}

function SavedServersProvider({ host, children }: PluginUIProviderProps<ReactNode>) {
  const state = useSavedServers(host);
  return <SavedServersContext.Provider value={state}>{children}</SavedServersContext.Provider>;
}

function usePicker() { return useContext(SavedServersContext)!; }

function SavedServersOverlay() {
  const state = usePicker();
  if (!state.connection) return null;
  const adding = state.panel === "add";
  return <Modal {...state.focus} opened={state.open} onClose={() => state.show(null)} title={adding ? "Add server" : "Switch server"} centered>
    {adding ? <AddServerForm onAdd={state.add} onBack={() => state.show("picker")} error={state.error} /> :
      <ServerPicker profiles={state.profiles} homeLabel={state.connection.homeLabel} onSelect={state.select} onAdd={() => state.show("add")} error={state.error}
        home={state.activeEndpoint === state.connection.homeEndpoint} active={state.activeEndpoint && endpointOrigin(state.activeEndpoint)} />}
  </Modal>;
}

export const savedServersUI: PluginUI<ReactNode> = {
  Provider: SavedServersProvider,
  commands: [{
    id: "saved-servers.switch",
    name: "Switch server…",
    description: "Choose a saved Pi server",
    placements: ["menus"],
    useAction() {
      const state = usePicker();
      return { run: () => { if (state.connection) state.show("picker"); }, disabled: !state.connection, keywords: ["remote", "host", "connection"] };
    },
  }],
  Overlay: SavedServersOverlay,
  useOverlayOpen: () => usePicker().open,
};

export const savedServersPlugin = definePlugin({ id: "saved-servers", web: () => savedServersUI });
