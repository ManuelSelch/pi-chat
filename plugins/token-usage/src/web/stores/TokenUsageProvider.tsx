import { createContext, useContext, type ReactNode } from "react";
import type { PluginUIHost, PluginUIProviderProps } from "@manuelselch/pi-sdk/plugins";

const Context = createContext<PluginUIHost | null>(null);

export function TokenUsageProvider({ host, children }: PluginUIProviderProps<ReactNode>) {
  return <Context.Provider value={host}>{children}</Context.Provider>;
}

export function useTokenUsageHost(): PluginUIHost {
  const host = useContext(Context);
  if (!host) throw new Error("Missing token-usage provider");
  return host;
}
