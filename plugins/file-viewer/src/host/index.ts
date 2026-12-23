import { definePlugin } from "@manuelselch/pi-sdk/plugins";
import { fileViewerContract } from "../contract.js";
import { filesAgentViewContract } from "../agent-view-contract.js";
import type { FilesAgentView } from "./agent-view.js";
import { FileService, FileReadError } from "./file-service.js";
export * from "../contract.js";
export { FileService, FileReadError } from "./file-service.js";

export interface FileViewerServices {getSession(sessionId:string):Promise<{projectPath:string}>}
interface AgentViewServices {
  view: FilesAgentView;
  onSessionEnded(listener: (sessionId: string) => void): () => void;
}
export function createFileViewerPlugin(services:FileViewerServices,files:Pick<FileService,"list"|"read"|"scan">=new FileService(),agent?:AgentViewServices) {
  async function safely<T>(sessionId:string,read:(projectPath:string)=>Promise<T>) {
    let projectPath:string;
    try {projectPath=(await services.getSession(sessionId)).projectPath;}
    catch {return {ok:false as const,error:{code:"sessionUnavailable" as const,message:"This session is no longer available."}};}
    try {return {ok:true as const,value:await read(projectPath)};}
    catch(error) {return {ok:false as const,error:error instanceof FileReadError ? {code:error.code,message:error.message} : {code:"readFailed" as const,message:"Unable to read this file or folder."}};}
  }
  return definePlugin({
    id:"file-viewer",provides:agent ? [fileViewerContract,filesAgentViewContract] : [fileViewerContract],host:()=>({setup(ctx) {
      if (agent) {
        const { view } = agent;
        const stop = agent.onSessionEnded(sessionId => view.endSession(sessionId));
        ctx.onCleanup(() => { stop(); view.dispose(); });
        ctx.provide(filesAgentViewContract, {
          async listen({ sessionId, viewId }) {
            await services.getSession(sessionId);
            return view.listen(sessionId, viewId);
          },
          complete: ({ viewId, id, answer }) => view.complete(viewId, id, answer),
          leave: ({ viewId }) => view.leave(viewId),
        });
      }
      ctx.provide(fileViewerContract,{
        list:input=>safely(input.sessionId,project=>files.list(project,input.path)),
        scan:input=>safely(input.sessionId,project=>files.scan(project)),
        read:input=>safely(input.sessionId,project=>files.read(project,input.path)),
      });
    }}),
  });
}
