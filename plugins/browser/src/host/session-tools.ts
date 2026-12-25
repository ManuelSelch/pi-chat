import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { PluginAgentSessions } from "@manuelselch/pi-sdk/plugins";
import { Type } from "typebox";
import type { PreviewRegistry } from "./preview-registry.js";

const result = <T>(text: string, details?: T) => ({ content: [{ type: "text" as const, text }], details });
const unavailable = () => result("This preview session is no longer available.");
const target = Type.Object({ id: Type.String({ minLength: 1, maxLength: 128 }) });

export function createPreviewSessionTools(previews: PreviewRegistry) {
  return (pi: Pick<ExtensionAPI, "registerTool">, sessions: PluginAgentSessions) => {
    const sessionIdFor = (ctx: ExtensionContext, signal?: AbortSignal) => {
      if (sessions.signal.aborted || signal?.aborted) return undefined;
      return sessions.viewSessionId(ctx.sessionManager.getSessionId());
    };
    pi.registerTool({
      name: "previews_start",
      label: "Start preview",
      description: "Start or reuse a foreground development server and reveal its loopback URL in this conversation's Previews panel. Run only a trusted command at the user's request; do not background or daemonize it. Reuse the same command, directory and origin to show another route of the same server. A registered URL may not be ready to load yet.",
      parameters: Type.Object({
        name: Type.String({ minLength: 1, maxLength: 160 }),
        cwd: Type.String({ minLength: 1, maxLength: 4096, description: "Directory within this session's working directory; use '.' for the session root." }),
        command: Type.String({ minLength: 1, maxLength: 8192 }),
        url: Type.String({ minLength: 1, maxLength: 4096 }),
      }),
      executionMode: "sequential",
      async execute(_id, input, signal, _update, ctx) {
        const sessionId = sessionIdFor(ctx, signal);
        if (!sessionId) return unavailable();
        try {
          const preview = await previews.start(sessionId, ctx.cwd, input, () => sessionIdFor(ctx, signal) === sessionId);
          if (!preview) return result("Preview did not start or is no longer available. Use a foreground server command.");
          return result(`Preview requested: ${preview.name} (${preview.id}) at ${preview.url}. The URL's readiness was not checked.`, preview);
        } catch (error) {
          return result(error instanceof Error ? error.message : "Unable to start preview.");
        }
      },
    });
    pi.registerTool({
      name: "previews_list",
      label: "List previews",
      description: "List only the managed previews for this conversation, including their IDs and URLs.",
      parameters: Type.Object({}),
      executionMode: "sequential",
      async execute(_id, _input, signal, _update, ctx) {
        const sessionId = sessionIdFor(ctx, signal);
        if (!sessionId) return unavailable();
        const snapshot = previews.snapshot(sessionId);
        return result(snapshot.previews.map(({ id, name, url }) => `${name} (${id}): ${url}`).join("\n") || "No managed previews in this session.", snapshot);
      },
    });
    pi.registerTool({
      name: "previews_open",
      label: "Reveal preview",
      description: "Reveal an existing preview of this conversation in Previews. Does not read or interact with the page.",
      parameters: target,
      executionMode: "sequential",
      async execute(_id, { id }, signal, _update, ctx) {
        const sessionId = sessionIdFor(ctx, signal);
        if (!sessionId) return unavailable();
        const preview = previews.open(sessionId, id);
        return preview ? result(`Reveal requested for ${preview.name} (${id}).`, preview) : result("Preview is not available in this session.");
      },
    });
    pi.registerTool({
      name: "previews_stop",
      label: "Stop preview",
      description: "Stop the managed development server by preview ID in this conversation only. All previews attached to the server close.",
      parameters: target,
      executionMode: "sequential",
      async execute(_id, { id }, signal, _update, ctx) {
        const sessionId = sessionIdFor(ctx, signal);
        if (!sessionId) return unavailable();
        const stopped = await previews.stop(sessionId, id);
        return result(stopped ? "Preview stopped." : "Preview was not found or its stop could not be confirmed.", stopped);
      },
    });
  };
}
