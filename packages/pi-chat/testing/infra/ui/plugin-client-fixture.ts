import type { PiClient } from "@manuelselch/pi-sdk";
import { initializeResult } from "../v2-fixtures.js";

/** Menu-only fixture: metadata and folder browsing, not lifecycle/network coverage. */
export function pluginFixtureRequest<T>(invoke: (client: PiClient) => Promise<T>): Promise<T> {
  const client = {
    getState: () => ({ plugins: initializeResult([]).plugins, connection: { phase: "ready" } }),
    subscribe: () => () => {},
    plugin: () => ({ browse: async () => ({ ok: true, listing: { path: "/repo", entries: [], breadcrumbs: [] } }) }),
  } as unknown as PiClient;
  return invoke(client);
}
