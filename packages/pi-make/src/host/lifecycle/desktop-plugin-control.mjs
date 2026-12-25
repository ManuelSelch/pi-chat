import { lstatSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { join } from "node:path";
import { readPluginSettings } from "./plugin-settings-pipe.mjs";

// Keep the socket path below Darwin's sockaddr_un limit, even with a long app state path.
function directoryFor(instance) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(instance)) throw new Error("Invalid managed server identity.");
  return `/tmp/pi-chat-${instance}`;
}

/** @param {string} instance @param {import('./plugin-settings-pipe.mjs').DesktopPluginSettings} settings */
export async function forwardPluginReload(instance, settings) {
  try {
    const directory = directoryFor(instance);
    const stat = lstatSync(directory);
    if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o777) !== 0o700) throw new Error();
    const body = JSON.stringify(settings);
    await new Promise((resolve, reject) => {
      const outgoing = request({ socketPath: join(directory, "control.sock"), method: "POST", path: "/reload",
        agent: false, signal: AbortSignal.timeout(60_000), headers: { "Content-Length": Buffer.byteLength(body) } }, response => {
        response.resume();
        response.on("error", reject);
        response.on("end", () => response.statusCode === 204 ? resolve(undefined) : reject(new Error()));
      });
      outgoing.on("error", reject);
      outgoing.end(body);
    });
  } catch { throw new Error("Could not apply desktop plugin settings."); }
}

/** @param {string} instance
 * @param {import('./plugin-settings-pipe.mjs').DesktopPluginSettings | undefined} initial
 * @param {ReadonlySet<string>} allowed
 * @param {(id: string, values: Record<string, string | boolean> | undefined, rebuild: boolean) => Promise<void>} apply
 */
export async function startDesktopPluginControl(instance, initial, allowed, apply) {
  const directory = directoryFor(instance);
  mkdirSync(directory, { mode: 0o700 });
  const revisions = new Map(Object.entries(initial?.revisions ?? {}));
  const unavailable = new Map(Object.entries(initial?.unavailable ?? {}));
  function receipt() {
    const next = join(directory, "receipt.tmp");
    writeFileSync(next, JSON.stringify({ pluginSettingsRevisions: Object.fromEntries(revisions),
      pluginSettingsUnavailable: Object.fromEntries(unavailable) }), { mode: 0o600 });
    renameSync(next, join(directory, "receipt.json"));
  }
  let busy = false;
  let closed = false;
  const server = createServer({ headersTimeout: 5000, requestTimeout: 5000, connectionsCheckingInterval: 1000 }, async (input, response) => {
    if (busy || closed || input.method !== "POST" || input.url !== "/reload") {
      input.resume();
      response.writeHead(409, { Connection: "close" }).end();
      return;
    }
    busy = true;
    try {
      const settings = await readPluginSettings(input);
      const [[id, revision] = [], ...extra] = Object.entries(settings.revisions);
      if (!id || extra.length || !allowed.has(id) || Object.keys(settings.unavailable ?? {}).length) throw new Error();
      await apply(id, Object.hasOwn(settings.values, id) ? settings.values[id] : undefined, settings.rebuild === true);
      if (closed) return;
      revisions.set(id, revision);
      unavailable.delete(id);
      receipt();
      response.writeHead(204).end();
    } catch { response.writeHead(409).end(); }
    finally { busy = false; }
  });
  try {
    receipt();
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(join(directory, "control.sock"), () => {
        server.removeListener("error", reject);
        resolve(undefined);
      });
    });
  } catch {
    rmSync(directory, { recursive: true, force: true });
    throw new Error("Could not start the private desktop plugin control channel.");
  }
  return () => {
    closed = true;
    server.close();
    server.closeAllConnections();
    rmSync(directory, { recursive: true, force: true });
  };
}
