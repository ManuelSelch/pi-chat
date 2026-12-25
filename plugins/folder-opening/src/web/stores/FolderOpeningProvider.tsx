import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { PluginUIHost, PluginUIProviderProps } from "@manuelselch/pi-sdk/plugins";

const FolderOpeningContext = createContext<{
  host: PluginUIHost;
  opened: boolean;
  failure?: string;
  open(): void;
  close(): void;
} | undefined>(undefined);

export function FolderOpeningProvider({ host, children }: PluginUIProviderProps<ReactNode>) {
  const [opened, setOpened] = useState(false);
  const [failure, setFailure] = useState<string>();
  const pending = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => { pending.current?.abort(); pending.current = null; }, []);

  function open() {
    if (opened || failure || pending.current) return;
    if (!host.connected || !host.openLocalFolderSession) { setOpened(true); return; }
    const operation = new AbortController();
    pending.current = operation;
    void host.openLocalFolderSession(host.projectPath, operation.signal).then(result => {
      if (!operation.signal.aborted && result === "unavailable") setOpened(true);
    }, error => {
      if (!operation.signal.aborted) setFailure(error instanceof Error ? error.message : "Unable to open the folder.");
    }).finally(() => { if (pending.current === operation) pending.current = null; });
  }
  function close() { setOpened(false); setFailure(undefined); }

  return <FolderOpeningContext.Provider value={{ host, opened, failure, open, close }}>
    {children}
  </FolderOpeningContext.Provider>;
}

export function useFolderOpening() {
  const value = useContext(FolderOpeningContext);
  if (!value) throw new Error("Folder opening must be used inside FolderOpeningProvider");
  return value;
}

export function useOpenFolderAction() {
  return { run: useFolderOpening().open };
}

export function useFolderPickerOpen() {
  const { opened, failure } = useFolderOpening();
  return opened || failure !== undefined;
}
