import { expect, test, vi } from "vitest";
import { bindDesktopSession } from "../desktop-session.js";

test("restores a saved session once, only after connecting", () => {
  const openSession = vi.fn();
  let notify = () => {};
  let connection = "connecting";
  const storage = new Map([["pi-chat:desktopResume", "/saved.jsonl"]]);
  const page = {
    __piChatDesktop: true,
    sessionStorage: { getItem: (key: string) => storage.get(key) ?? null, removeItem: (key: string) => storage.delete(key) },
  };
  const unbind = bindDesktopSession({
    subscribe(listener) { notify = listener; return () => {}; },
    getSnapshot: () => ({ app: { connection, viewClosed: false, activeSessionId: "s", tabs: [{ sessionId: "s", sessionPath: "/saved.jsonl", status: "running" }] }, openSession }),
  }, page);
  expect(openSession).not.toHaveBeenCalled();

  connection = "open";
  notify();
  notify();

  expect(openSession).toHaveBeenCalledExactlyOnceWith("/saved.jsonl");
  expect(page).toHaveProperty("__piChatDesktopSession", { path: "/saved.jsonl", busy: true });
  expect(page.sessionStorage.getItem("pi-chat:desktopResume")).toBeNull();
  unbind();
});
