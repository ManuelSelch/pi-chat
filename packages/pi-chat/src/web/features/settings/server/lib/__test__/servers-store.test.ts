import { describe, expect, it } from "vitest";
import { addServer, loadServers, saveServers, serverEndpoint } from "../servers-store.js";

function memoryStorage() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
}

describe("saved Pi servers", () => {
  it("persists a selected remote without touching the original workspace preference", () => {
    const storage = memoryStorage();
    storage.setItem("pi-chat:serverEndpoint", "ws://localhost:8788/ws?profile=original");
    const added = addServer(loadServers("http:", storage), " Linux Box ", "https://linux.example/", "http:");
    if (typeof added === "string") throw new Error(added);
    expect(saveServers(added, storage)).toBeUndefined();
    const loaded = loadServers("http:", storage);
    expect(loaded).toEqual({ profiles: [{ name: "Linux Box", origin: "https://linux.example" }], selected: "https://linux.example" });
    expect(serverEndpoint(loaded.selected!)).toBe("wss://linux.example/ws");
    saveServers({ ...loaded, selected: null }, storage);
    expect(loadServers("http:", storage).selected).toBeNull();
    expect(storage.getItem("pi-chat:serverEndpoint")).toBe("ws://localhost:8788/ws?profile=original");
  });

  it("does not store credentials, paths, query strings, or an insecure URL on HTTPS", () => {
    const empty = { profiles: [], selected: null };
    for (const address of ["https://name:secret@remote.example", "https://remote.example/?token=secret", "https://remote.example/#key", "https://remote.example/path", "http://remote.example", "file:///tmp/chat"])
      expect(typeof addServer(empty, "Remote", address, "https:")).toBe("string");
  });

  it("rejects duplicate origins instead of creating multiple identities for one machine", () => {
    const state = { profiles: [{ name: "Remote", origin: "https://remote.example" }], selected: null };
    expect(addServer(state, "Second", "https://REMOTE.example:443/", "https:")).toMatch(/already saved/i);
  });
});
