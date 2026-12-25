import { createContext, useContext, useState, type ReactNode } from "react";
import { AddServerDialog } from "../features/settings/server/components/AddServerDialog.js";
import type { ServerIdentity } from "../features/settings/server/components/SavedServerMenu.js";
import { addServer, saveServers, type SavedServers } from "../features/settings/server/lib/servers-store.js";

export interface ServerProfileControls {
  servers: SavedServers;
  local: ServerIdentity;
  active: ServerIdentity;
  error?: string;
  select(origin: string | null): void;
  add(): void;
}
const ServerProfilesContext = createContext<ServerProfileControls | undefined>(undefined);

export function useServerProfiles() { return useContext(ServerProfilesContext); }

export function ServerProfilesProvider({ servers, local, children, reload = () => window.location.reload() }: {
  servers: SavedServers; local: ServerIdentity; children: ReactNode; reload?: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string>();
  const selected = servers.profiles.find(profile => profile.origin === servers.selected);
  const active = selected ? { name: selected.name, remote: true } : local;

  function apply(next: SavedServers): string | undefined {
    const failure = saveServers(next);
    if (failure) return failure;
    reload(); // Rebuild every browser/plugin/session projection; never mutate the old server.
  }
  function select(origin: string | null) {
    if (origin === servers.selected) return;
    setError(apply({ ...servers, selected: origin }));
  }
  function connect(name: string, address: string): string | undefined {
    const next = addServer(servers, name, address, window.location.protocol);
    if (typeof next === "string") return next;
    if (next.selected === window.location.origin) return "This workspace server is already available in the menu.";
    return apply(next);
  }

  return <ServerProfilesContext.Provider value={{ servers, local, active, error, select, add: () => { setError(undefined); setAdding(true); } }}>
    {children}
    {adding && <AddServerDialog onClose={() => setAdding(false)} onConnect={connect} />}
  </ServerProfilesContext.Provider>;
}
