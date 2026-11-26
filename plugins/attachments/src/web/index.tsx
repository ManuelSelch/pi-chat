import { useSyncExternalStore, type ReactNode } from "react";
import { definePlugin, type PluginComposerContext, type PluginUI } from "@manuelselch/pi-sdk/plugins";
import { attachmentsContract } from "../contract.js";
import { AttachmentsProvider, useAttachments } from "./stores/AttachmentsProvider.js";
import { AttachmentPicker } from "./components/AttachmentPicker.js";
import { AttachmentThumbnails } from "./components/AttachmentThumbnails.js";
import { MessageImages } from "./components/MessageImages.js";

function useComposer(context: PluginComposerContext) {
  const { drafts, host } = useAttachments();
  const draft = useSyncExternalStore(drafts.subscribe, () => drafts.snapshot(context.draftKey));
  const enabled = context.enabled && host.connected;
  const add = (files: Parameters<typeof drafts.add>[2]) => { if (enabled) drafts.add(context.draftKey, context.sessionId, files); };
  return {
    references: draft.items.flatMap(item => item.reference ? [item.reference] : []),
    hasParts: draft.items.length > 0,
    blocked: draft.items.some(item => item.status !== "ready"),
    actions: <AttachmentPicker disabled={!enabled} add={add} />,
    attachments: <AttachmentThumbnails draft={draft} disabled={!enabled} remove={id => drafts.remove(context.draftKey, id)} retry={id => drafts.retry(context.draftKey, context.sessionId, id)} />,
    acceptFiles(files: Parameters<typeof drafts.add>[2]) { if (!enabled || !files.length) return false; add(files); return true; },
    delivered(references: Parameters<typeof drafts.delivered>[1]) { drafts.delivered(context.draftKey, references); },
  };
}
function useDraftPresence(sessionId: string) {
  const { drafts } = useAttachments();
  return useSyncExternalStore(drafts.subscribe, () => drafts.hasSessionDraft(sessionId));
}
export const attachmentsUI: PluginUI<ReactNode> = { Provider: AttachmentsProvider, useComposer, useDraftPresence, MessageImages };
export const attachmentsPlugin = definePlugin({ id: "attachments", provides: [attachmentsContract], web: () => attachmentsUI });
export * from "../contract.js";
