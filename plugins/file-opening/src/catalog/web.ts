import { createContext, createElement, useContext, useMemo, type ReactNode } from "react";
import { definePlugin, type PluginUIProviderProps } from "@manuelselch/pi-sdk/plugins";
import { createFileOpeningActions } from "../web/index.js";

const ActionsContext = createContext<ReturnType<typeof createFileOpeningActions> | null>(null);
function FileOpeningProvider({ host, children }: PluginUIProviderProps<ReactNode>) {
  const actions = useMemo(() => createFileOpeningActions(host.request), [host.request]);
  return createElement(ActionsContext.Provider, { value: actions }, children);
}
function useFileActions() {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error("File actions need their plugin provider.");
  return actions;
}
export const plugin = definePlugin({ id: "file-opening", web: () => ({ Provider: FileOpeningProvider, useFileActions }) });
