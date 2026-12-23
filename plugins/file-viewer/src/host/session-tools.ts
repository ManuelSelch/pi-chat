import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { PluginAgentSessions } from "@manuelselch/pi-sdk/plugins";
import { Type } from "typebox";
import { openFileInput } from "../agent-view-contract.js";
import type { FilesAgentView } from "./agent-view.js";

const messages = {
  opened: "Opened in Files.",
  denied: "Files Open is off.",
  noView: "No active view.",
  openFailed: "Could not open that file and line in Files.",
} as const;
const result = (text: string) => ({ content: [{ type: "text" as const, text }], details: undefined });

export function createFilesSessionTools(view: FilesAgentView) {
  return (pi: Pick<ExtensionAPI, "registerTool">, sessions: PluginAgentSessions) => {
    pi.registerTool({
      name: "files_open",
      label: "Open in Files",
      description: "At the user's request, open a project file at a 1-based line beside this conversation in Pi Chat. Does not read the file or selection into the conversation.",
      parameters: Type.Object({ path: Type.String({ minLength: 1, maxLength: 4096 }), line: Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }) }),
      executionMode: "sequential",
      async execute(_id, input, signal, _update, ctx) {
        const parsed = openFileInput.safeParse(input);
        if (!parsed.success) return result(messages.openFailed);
        const sessionId = sessions.viewSessionId(ctx.sessionManager.getSessionId());
        if (!sessionId) return result(messages.noView);
        const answer = await view.request(sessionId, { kind: "open", ...parsed.data }, signal);
        return result(answer.kind === "selection" || answer.kind === "noSelection" ? messages.openFailed : messages[answer.kind]);
      },
    });
    pi.registerTool({
      name: "files_see",
      label: "See Files selection",
      description: "At the user's request, read only the current text selection in the Files panel of this conversation in Pi Chat. Does not read unselected file content.",
      parameters: Type.Object({}),
      executionMode: "sequential",
      async execute(_id, _input, signal, _update, ctx) {
        const sessionId = sessions.viewSessionId(ctx.sessionManager.getSessionId());
        if (!sessionId) return result(messages.noView);
        const answer = await view.request(sessionId, { kind: "see" }, signal);
        if (answer.kind === "selection") return result(answer.text);
        if (answer.kind === "denied") return result("Files See is off.");
        if (answer.kind === "noSelection") return result("No text selected in Files.");
        return result(messages.noView);
      },
    });
  };
}
