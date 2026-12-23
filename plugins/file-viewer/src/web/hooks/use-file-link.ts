import {useCallback} from "react";
import type {PluginFileLink, PluginFileLinkContext} from "@manuelselch/pi-sdk/plugins";
import {makeScope, useFileViewer} from "../stores/FileViewerProvider.js";
import { useFilesAgentView } from "./use-agent-view.js";

/** Only Files knows its navigation state; the shell merely opens its contribution. */
export function useFileLink(context:PluginFileLinkContext) {
  useFilesAgentView(context);
  const {openPanel}=context;
  const {host,navigate}=useFileViewer();
  return useCallback(async(link:PluginFileLink)=>{
    const scope=makeScope(link.sessionId,host.projectPath);
    if(!scope || link.sessionId!==host.activeSessionId)
      throw new DOMException("The transcript session changed.","AbortError");
    if(!host.connected) throw new Error("Reconnect to read files.");
    if(!openPanel("file-viewer.files")) throw new Error("The Files panel is unavailable.");
    await navigate(scope,link.path,link.line,link.endLine);
  },[host.activeSessionId,host.projectPath,host.connected,navigate,openPanel]);
}
