import { execFile } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";

const exec = promisify(execFile);
export const widgetHost = "127.0.0.1";

export async function availablePort(port: number) {
  const server = createServer();
  return new Promise<number>((resolve, reject) => {
    server.once("error", (error: NodeJS.ErrnoException) => {
      reject(new Error(error.code === "EADDRINUSE" ? `Port ${port} is already in use.` : "Could not reserve a loopback port."));
    });
    server.listen(port, widgetHost, () => {
      const address = server.address();
      server.close(() => typeof address === "object" && address ? resolve(address.port) : reject(new Error("No loopback port was assigned.")));
    });
  });
}

// A successful HTTP probe alone could attach the widget to an unrelated service.
async function ownsListener(port: number, group: number) {
  let pids: string[];
  try {
    const result = await exec("lsof", ["-nP", "-t", `-i4TCP:${port}`, "-sTCP:LISTEN"], { timeout: 2000 });
    pids = result.stdout.trim().split(/\s+/).filter(pid => /^\d+$/.test(pid));
  } catch (error) {
    const code = (error as { code?: string | number }).code;
    if (code === 1) return false;
    if (code === "ENOENT") throw new Error("Project Widgets requires lsof to verify the app owns its port.");
    throw new Error("Could not verify the app owns its port.");
  }
  if (!pids.length) return false;
  const { stdout } = await exec("ps", ["-o", "pgid=", "-p", pids.join(",")], { timeout: 2000 }).catch(() => ({ stdout: "" }));
  const groups = stdout.trim().split(/\s+/).filter(Boolean);
  return groups.length === pids.length && groups.every(item => Number(item) === group);
}

export async function waitForWidget(url: URL, pid: number, signal: AbortSignal) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(20_000)]);
  while (!deadline.aborted) {
    const response = await fetch(url, { signal: AbortSignal.any([deadline, AbortSignal.timeout(800)]), redirect: "manual" }).catch(() => null);
    if (response) {
      void response.body?.cancel().catch(() => {});
      if (response.ok && await ownsListener(Number(url.port), pid)) return;
    }
    await delay(250, undefined, { signal: deadline }).catch(() => {});
  }
  signal.throwIfAborted();
  throw new Error("The app did not return HTTP success on its own loopback port before the timeout. Check its launch command and logs.");
}
