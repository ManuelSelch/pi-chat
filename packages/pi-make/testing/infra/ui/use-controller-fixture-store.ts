import { useLayoutEffect, useMemo, useState } from "react";
import { createChatStore, type ChatController, type ChatSnapshot, type ChatStore } from "../../../src/web/app/stores/chat-store.js";
import { usePromptPresentation } from "../../../src/web/features/extensions/prompts/hooks/use-prompt-presentation.js";

/** Focus fixtures replace commands/transport only; real selectors and prompt drafts remain mounted. */
export function useControllerFixtureStore(controller: ChatController): ChatStore {
  const [base] = useState(() => createChatStore(controller.serverEndpoint));
  const input = useMemo(() => ({ ...controller.app, respond: controller.respondToPrompt }), [controller.app, controller.respondToPrompt]);
  const promptPresentation = usePromptPresentation(input);
  const commands = { ...base.getSnapshot().commands, ...Object.fromEntries(Object.entries(controller).filter(([, value]) => typeof value === "function")) };
  const next: ChatSnapshot = { ...base.getSnapshot(), ...controller, commands, promptPresentation };
  const [holder] = useState(() => {
    const listeners = new Set<() => void>();
    return { snapshot: next, listeners, store: { ...base, getSnapshot: () => holder.snapshot, getApp: () => holder.snapshot.app,
      subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; } } };
  });
  useLayoutEffect(() => {
    holder.snapshot = next;
    for (const listener of [...holder.listeners]) listener();
  });
  return holder.store;
}
