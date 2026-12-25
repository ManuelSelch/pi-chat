import { describe, expect, it } from "vitest";
import { addServer, loadServers, saveServers, serverEndpoint } from "../lib/servers-store.js";

function memoryStorage() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
}

describe("saved Pi server profiles", () => {
  it("persists profiles without owning a selected server or overriding the base endpoint", () => {
    const storage = memoryStorage();
    storage.setItem("pi-chat:serverEndpoint", "ws://localhost:8788/ws?profile=original");
    const added = addServer([], " Linux Box ", "https://linux.example/", "http:");
    if (typeof added === "string") throw new Error(added);
    expect(saveServers([added], storage)).toBeUndefined();
    expect(loadServers("http:", storage)).toEqual([{ name: "Linux Box", origin: "https://linux.example" }]);
    expect(serverEndpoint(added.origin)).toBe("wss://linux.example/ws");
    expect(storage.getItem("pi-chat:serverEndpoint")).toBe("ws://localhost:8788/ws?profile=original");
    expect(storage.getItem("pi-chat:savedServers")).not.toContain("selected");
  });

  it("rejects credentials, paths, query strings, and an insecure URL on HTTPS", () => {
    for (const address of ["https://name:secret@remote.example", "https://remote.example/?token=secret", "https://remote.example/#key", "https://remote.example/path", "http://remote.example", "file:///tmp/chat"])
      expect(typeof addServer([], "Remote", address, "https:")).toBe("string");
  });

  it("rejects duplicate origins", () => {
    const profiles = [{ name: "Remote", origin: "https://remote.example" }];
    expect(addServer(profiles, "Second", "https://REMOTE.example:443/", "https:")).toMatch(/already saved/i);
  });
});
