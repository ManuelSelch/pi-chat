import { createFileViewerPlugin, fileViewerContract, type FileViewerServices } from "../host/index.js";
import { filesAgentViewContract } from "../agent-view-contract.js";
import { FilesAgentView } from "../host/agent-view.js";
import { createFilesSessionTools } from "../host/session-tools.js";

export function createPlugin(services: FileViewerServices & { onSessionEnded(listener: (sessionId: string) => void): () => void }) {
  const view = new FilesAgentView();
  return {
    plugin: createFileViewerPlugin(services, undefined, { view, onSessionEnded: services.onSessionEnded }),
    rpcContracts: [fileViewerContract, filesAgentViewContract],
    sessionTools: createFilesSessionTools(view),
  };
}
