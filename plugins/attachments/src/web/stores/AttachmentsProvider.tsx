import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { PluginUIHost, PluginUIProviderProps } from "@manuelselch/pi-sdk/plugins";
import { attachmentsContract } from "../../contract.js";
import { AttachmentDrafts } from "./attachment-drafts.js";

const Context = createContext<{ drafts: AttachmentDrafts; host: PluginUIHost } | undefined>(undefined);
export function AttachmentsProvider({ host, children }: PluginUIProviderProps<ReactNode>) {
  const currentHost = useRef(host);
  currentHost.current = host;
  const [drafts, setDrafts] = useState(() => createDrafts());
  function createDrafts() {
    return new AttachmentDrafts({
      async upload(sessionId, file) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = "";
        for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
        const result = await currentHost.current.request(client => client.plugin(attachmentsContract).upload({ sessionId, name: file.name.slice(0, 255), mimeType: file.type as "image/png" | "image/jpeg" | "image/webp", data: btoa(binary) }));
        if (!result.ok) throw new Error(result.error);
        return result.value;
      },
      async remove(sessionId, id) { await currentHost.current.request(client => client.plugin(attachmentsContract).remove({ sessionId, id })); },
    }, { create: file => URL.createObjectURL(file as File), revoke: url => URL.revokeObjectURL(url) });
  }
  useEffect(() => {
    // StrictMode probes dispose the first instance before any user input exists.
    const next = createDrafts();
    setDrafts(next);
    return () => next.dispose();
  }, []);
  return <Context.Provider value={{ drafts, host }}>{children}</Context.Provider>;
}
export function useAttachments() {
  const value = useContext(Context);
  if (!value) throw new Error("Attachments require their plugin provider.");
  return value;
}
