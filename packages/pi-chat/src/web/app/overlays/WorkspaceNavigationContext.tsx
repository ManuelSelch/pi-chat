import { createContext, useContext, useState, type ReactNode } from "react";
import { Channel } from "../plugins/plugin-bridge.js";

/** Shared shell navigation channel, available outside the overlay controller. */
const NavigationContext = createContext(new Channel<{ query: string } | null>(null));
export function WorkspaceNavigationProvider({ children }: { children: ReactNode }) {
  const [channel] = useState(() => new Channel<{ query: string } | null>(null));
  return <NavigationContext.Provider value={channel}>{children}</NavigationContext.Provider>;
}
export function useWorkspaceNavigation() { return useContext(NavigationContext); }
