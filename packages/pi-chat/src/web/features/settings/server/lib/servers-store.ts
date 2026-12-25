import { z } from "zod";

const storageKey = "pi-chat:savedServers";
const profileSchema = z.object({ name: z.string().trim().min(1).max(64), origin: z.string() });
const serversSchema = z.object({ profiles: z.array(profileSchema), selected: z.string().nullable() });
export type SavedServers = z.infer<typeof serversSchema>;
const empty: SavedServers = { profiles: [], selected: null };

function serverOrigin(address: string, pageProtocol: string): string | undefined {
  if (!/^https?:\/\/[^/@?#\\]+\/?$/i.test(address) || /[\s\u0000-\u0020\u007f]/.test(address)) return;
  try {
    const url = new URL(address);
    if (url.username || url.password || url.hostname.includes("*") || url.pathname !== "/") return;
    if (pageProtocol === "https:" && url.protocol !== "https:") return;
    return url.origin;
  } catch { return; }
}

export function serverEndpoint(origin: string): string {
  return `${origin.replace(/^http/, "ws")}/ws`;
}

export function loadServers(pageProtocol: string, storage?: Pick<Storage, "getItem">): SavedServers {
  try {
    const raw = (storage ?? window.localStorage).getItem(storageKey);
    const saved = serversSchema.safeParse(raw === null ? null : JSON.parse(raw));
    if (!saved.success) return empty;
    const profiles = saved.data.profiles.filter(profile => serverOrigin(profile.origin, pageProtocol) === profile.origin);
    return { profiles, selected: profiles.some(profile => profile.origin === saved.data.selected) ? saved.data.selected : null };
  } catch { return empty; }
}

export function saveServers(state: SavedServers, storage?: Pick<Storage, "setItem">): string | undefined {
  try { (storage ?? window.localStorage).setItem(storageKey, JSON.stringify(state)); }
  catch { return "Could not save servers in this workspace. The connection has not changed."; }
}

export function addServer(state: SavedServers, name: string, address: string, pageProtocol: string): SavedServers | string {
  const origin = serverOrigin(address.trim(), pageProtocol);
  const profile = profileSchema.safeParse({ name, origin });
  if (!name.trim() || name.trim().length > 64) return "Enter a name of 1 to 64 characters.";
  if (!origin || !profile.success) return pageProtocol === "https:"
    ? "Enter an HTTPS Pi Chat origin without a path, credentials, query, or fragment."
    : "Enter an HTTP or HTTPS Pi Chat origin without a path, credentials, query, or fragment.";
  if (state.profiles.some(server => server.origin === origin)) return "This server is already saved.";
  return { profiles: [...state.profiles, profile.data], selected: origin };
}
