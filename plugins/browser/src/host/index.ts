import { definePlugin } from "@manuelselch/pi-sdk/plugins";
import { previewContract } from "../contract.js";
import { projectWidgetContract } from "../project-widget-contract.js";
import { createProjectWidgets } from "./project-widgets.js";
import { PreviewRegistry } from "./preview-registry.js";
import { createPreviewSessionTools } from "./session-tools.js";
export * from "../contract.js";

export interface PreviewServices {
  getSession(sessionId: string): Promise<{ projectPath: string }>;
  onSessionEnded(listener: (sessionId: string) => void): () => void;
}

export function createPreviewPlugin(services: PreviewServices, options?: { widgetConfigFile?: string }) {
  let active: PreviewRegistry | undefined;
  async function available(sessionId: string) {
    try { await services.getSession(sessionId); return true; }
    catch { return false; }
  }
  const plugin = definePlugin({
    id: "browser",
    provides: [previewContract, projectWidgetContract],
    host: () => ({ setup(ctx) {
      const previews = new PreviewRegistry();
      const widgets = createProjectWidgets(id => services.getSession(id), options?.widgetConfigFile);
      const unsubscribe = services.onSessionEnded(id => previews.endSession(id));
      ctx.onCleanup(() => {
        if (active === previews) active = undefined;
        unsubscribe();
        return Promise.all([previews.dispose(), widgets.dispose()]).then(() => undefined);
      });
      active = previews;
      ctx.provide(projectWidgetContract, widgets);
      ctx.provide(previewContract, {
        async list({ sessionId }) {
          if (!await available(sessionId) || ctx.signal.aborted) return { previews: [], reveal: null };
          return previews.snapshot(sessionId);
        },
        async stop({ sessionId, id }) {
          if (!await available(sessionId) || ctx.signal.aborted) return false;
          return previews.stop(sessionId, id);
        },
      });
    } }),
  });
  const sessionTools: ReturnType<typeof createPreviewSessionTools> = (pi, sessions) => {
    if (active) createPreviewSessionTools(active)(pi, sessions);
  };
  return { plugin, rpcContracts: [previewContract, projectWidgetContract], sessionTools };
}
