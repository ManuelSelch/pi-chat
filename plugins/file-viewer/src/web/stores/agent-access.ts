import { useSyncExternalStore } from "react";

const changeEvent = "pi-chat-files-agent-access";
type Permission = "open" | "see";
const permissionBits: Record<Permission, number> = { open: 1, see: 2 };

function key(endpoint: string) { return `pi-chat.files.access:${endpoint}`; }
function read(endpoint?: string): number {
  if (!endpoint) return 0;
  try {
    const value = window.localStorage.getItem(key(endpoint));
    return value !== null && /^[0-3]$/.test(value) ? Number(value) : 0;
  }
  catch { return 0; }
}
export function allowsFilesAccess(endpoint: string | undefined, permission: Permission): boolean {
  return (read(endpoint) & permissionBits[permission]) !== 0;
}
function subscribe(update: () => void) {
  window.addEventListener(changeEvent, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(changeEvent, update);
    window.removeEventListener("storage", update);
  };
}
export function useFilesAgentAccess(endpoint?: string) {
  const grant = useSyncExternalStore(subscribe, () => read(endpoint), () => 0);
  return {
    isAllowed: (permission: Permission) => (grant & permissionBits[permission]) !== 0,
    set(permission: Permission, allowed: boolean) {
      if (!endpoint) return;
      const bit = permissionBits[permission];
      try { window.localStorage.setItem(key(endpoint), String(allowed ? read(endpoint) | bit : read(endpoint) & ~bit)); }
      catch { return; }
      window.dispatchEvent(new Event(changeEvent));
    },
  };
}
