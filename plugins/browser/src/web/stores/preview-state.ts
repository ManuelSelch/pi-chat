import { previewUrl } from "../../domain/preview-url.js";

export interface Preview {
  id: string;
  name: string;
  url: string;
  managedId: string | null;
  revision: number;
  stopStatus?: "loading" | "error";
}

interface Reveal { id: string; token: string }
interface Snapshot { previews: { id: string; name: string; url: string }[]; reveal: Reveal | null }
export interface SessionPreviews {
  previews: ReadonlyMap<string, Preview>;
  openIds: readonly string[];
  activeId: string | null;
  reveal: Reveal | null;
  managedToken?: string;
}
export const emptySession: SessionPreviews = { previews: new Map(), openIds: [], activeId: null, reveal: null };

export function show(state: SessionPreviews, id: string, token?: string): SessionPreviews {
  if (!state.previews.has(id)) return state;
  return {
    ...state, activeId: id, reveal: token ? { id, token } : null,
    openIds: state.openIds.includes(id) ? state.openIds : [...state.openIds, id],
  };
}

function retainOpen(state: SessionPreviews, openIds: readonly string[]): SessionPreviews {
  if (state.openIds.length === openIds.length) return state;
  const { activeId, reveal } = state;
  const index = state.openIds.indexOf(activeId ?? "");
  const replacement = state.openIds.slice(index + 1).find(id => openIds.includes(id))
    ?? state.openIds.slice(0, index).findLast(id => openIds.includes(id)) ?? null;
  return {
    ...state, openIds,
    activeId: activeId && !openIds.includes(activeId) ? replacement : activeId,
    reveal: reveal && openIds.includes(reveal.id) ? reveal : null,
  };
}

export function close(state: SessionPreviews, id: string): SessionPreviews {
  return retainOpen(state, state.openIds.filter(open => open !== id));
}

export function remove(state: SessionPreviews, id: string): SessionPreviews {
  if (!state.previews.has(id)) return state;
  const previews = new Map(state.previews);
  previews.delete(id);
  return { ...close(state, id), previews };
}

export function updatePreview(state: SessionPreviews, id: string, change: (preview: Preview) => Preview): SessionPreviews {
  const preview = state.previews.get(id);
  return preview ? { ...state, previews: new Map(state.previews).set(id, change(preview)) } : state;
}

export function reconcile(state: SessionPreviews, snapshot: Snapshot, origin: string): SessionPreviews {
  const previews = new Map([...state.previews].filter(([, preview]) => preview.managedId === null));
  for (const { id: managedId, name, url: input } of snapshot.previews) {
    let url: string;
    try { url = previewUrl(input, origin); }
    catch { continue; }
    const id = `managed:${managedId}`;
    const current = state.previews.get(id);
    previews.set(id, current?.name === name && current.url === url ? current
      : { ...current, id, url, name, managedId, revision: current?.revision ?? 0 });
  }
  const changed = previews.size !== state.previews.size || [...previews].some(([id, preview]) => state.previews.get(id) !== preview);
  const next = changed ? retainOpen({ ...state, previews }, state.openIds.filter(id => previews.has(id))) : state;
  const reveal = snapshot.reveal;
  if (!reveal || reveal.token === next.managedToken) return next;
  // One snapshot can contain several starts. Open every new entry, but focus only the latest request.
  const added = [...previews.keys()].filter(id => !state.previews.has(id));
  return show({ ...next, openIds: [...next.openIds, ...added], managedToken: reveal.token }, `managed:${reveal.id}`, `managed:${reveal.token}`);
}
