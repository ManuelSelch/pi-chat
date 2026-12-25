interface DesktopPage {
  __piChatDesktop?: boolean;
  __piChatDesktopSession?: { path: string | null; busy: boolean };
  sessionStorage: Pick<Storage, "getItem" | "removeItem">;
}

declare global {
  interface Window extends Omit<DesktopPage, "sessionStorage"> {}
}

interface SessionSource {
  subscribe(listener: () => void): () => void;
  getSnapshot(): {
    openSession(path: string): void;
    app: {
      connection: string;
      viewClosed?: boolean;
      activeSessionId: string;
      tabs: readonly { sessionId: string; sessionPath?: string; status: string }[];
    };
  };
}

/** A one-shot navigation handoff; the native app never submits a prompt. */
export function bindDesktopSession(store: SessionSource, page: DesktopPage, remote = false): () => void {
  if (!page.__piChatDesktop) return () => {};
  if (remote) {
    // Native controls act on the local backend. Never give them a remote path,
    // and require confirmation because the local server may still have active work.
    page.__piChatDesktopSession = { path: null, busy: true };
    return () => { delete page.__piChatDesktopSession; };
  }
  const key = "pi-chat:desktopResume";
  const publish = () => {
    const { app, openSession } = store.getSnapshot();
    if (app.connection !== "open") {
      delete page.__piChatDesktopSession;
      return;
    }
    const active = app.tabs.find(tab => tab.sessionId === app.activeSessionId);
    page.__piChatDesktopSession = {
      path: app.viewClosed ? null : active?.sessionPath ?? null,
      busy: app.tabs.some(tab => tab.status === "running" || tab.status === "blocked"),
    };
    try {
      const path = page.sessionStorage.getItem(key);
      if (!path) return;
      page.sessionStorage.removeItem(key);
      openSession(path);
    } catch { /* Navigation still works when browser storage is unavailable. */ }
  };
  const unsubscribe = store.subscribe(publish);
  publish();
  return unsubscribe;
}
