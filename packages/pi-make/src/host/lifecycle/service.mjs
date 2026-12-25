import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, openSync, closeSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { pluginSettingsFlag } from "./plugin-settings-pipe.mjs";

/** @typedef {import('./plugin-settings-pipe.mjs').DesktopPluginSettings} DesktopPluginSettings */

/** @typedef {{ home: string, cwd: string, port: number, nodePath: string, prebuilt?: boolean }} LaunchConfig */
/** @typedef {{ pid: number, id: string, pluginSettingsRevisions?: Record<string, string>, pluginSettingsUnavailable?: Record<string, string> }} Running */
/** @typedef {{ id: string, phase: string, message: string }} Operation */

export function stateDirectory() {
  return process.env.PI_CHAT_STATE_DIR || join(homedir(), ".pi", "agent", "pi-chat");
}

/** @param {string} file */
function read(file) {
  try { return JSON.parse(readFileSync(file, "utf8")); }
  catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) return undefined;
    throw error;
  }
}

/** @param {string} directory @param {string} name @param {unknown} value */
function publish(directory, name, value) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const target = join(directory, name);
  const temporary = `${target}.${process.pid}.tmp`;
  writeFileSync(temporary, JSON.stringify(value), { mode: 0o600 });
  renameSync(temporary, target);
}

/** Launch intent survives a crashed or stopped server. @param {string} directory @returns {LaunchConfig | undefined} */
export function readConfig(directory) {
  const value = read(join(directory, "config.json"));
  if (!value || ![value.home, value.cwd, value.nodePath].every(item => typeof item === "string" && isAbsolute(item)) ||
      !Number.isInteger(value.port) || value.port < 1 || value.port > 65535) return undefined;
  return value;
}

/** @param {string} directory @returns {Running | undefined} */
export function readRunning(directory) {
  const value = read(join(directory, "running.json"));
  if (!value || !Number.isSafeInteger(value.pid) || value.pid <= 0 || typeof value.id !== "string" || !value.id) return undefined;
  return value;
}

/** @param {string} directory @returns {Operation | undefined} */
export function readOperation(directory) {
  const operation = read(join(directory, "operation.json"));
  if (operation && ["succeeded", "failed"].includes(operation.phase) && existsSync(join(directory, "lifecycle-lock"))) {
    const owner = read(join(directory, "lifecycle-lock/owner.json"));
    // Keep terminal status private until a live helper has released its lock.
    // A dead owner must remain recoverable rather than appearing active forever.
    if (!owner || !Number.isSafeInteger(owner.pid) || owner.pid <= 0 || alive(owner.pid))
      return { ...operation, phase: "finishing", message: "Finishing Pi Chat lifecycle operation…" };
  }
  if (operation && !["succeeded", "failed"].includes(operation.phase)) {
    const owner = read(join(directory, "lifecycle-lock/owner.json"));
    if (!owner || !Number.isSafeInteger(owner.pid) || owner.pid <= 0 || !alive(owner.pid))
      return { ...operation, phase: "failed", message: `Lifecycle helper exited before confirming success. Check ${directory} and retry.` };
  }
  return operation;
}

/** Missing records never delete launch intent. @param {number} pid */
function alive(pid) {
  try { process.kill(pid, 0); return true; }
  catch (error) {
    if (error.code === "ESRCH") return false;
    throw error;
  }
}

/** @param {number} port */
export async function probePort(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1500) });
    const body = response.ok && await response.json().catch(() => undefined);
    return body?.ok === true ? "pi-chat" : "other";
  } catch (error) { return error.cause?.code === "ECONNREFUSED" ? "free" : "other"; }
}

/** Verify the listener's incarnation, not merely an arbitrary live PID. @param {LaunchConfig} config @param {Running} running */
async function ownsListener(config, running) {
  try {
    const response = await fetch(`http://127.0.0.1:${config.port}/api/pi-chat/instance`, { signal: AbortSignal.timeout(1500) });
    const body = response.ok && await response.json();
    return body?.id === running.id && body?.pid === running.pid;
  } catch { return false; }
}

/** @param {string} directory */
export async function discover(directory) {
  const config = readConfig(directory);
  const running = readRunning(directory);
  if (!config || !running || !alive(running.pid) || !await ownsListener(config, running) || await probePort(config.port) !== "pi-chat") return undefined;
  return { ...config, ...running };
}

/** @param {string} directory @param {LaunchConfig} config */
async function stop(directory, config) {
  const running = readRunning(directory);
  if (!running) {
    if (await probePort(config.port) !== "free") throw new Error(`Port ${config.port} has an untracked listener; refusing to stop it.`);
    return;
  }
  if (alive(running.pid)) {
    if (!await ownsListener(config, running)) throw new Error("Cannot verify the managed server identity; refusing to signal its PID.");
    process.kill(running.pid, "SIGTERM");
    const deadline = Date.now() + 10000;
    while (alive(running.pid) && Date.now() < deadline) await delay(100);
    if (alive(running.pid)) throw new Error("Pi Chat did not exit after SIGTERM; no replacement was started.");
  }
  if (await probePort(config.port) !== "free") throw new Error(`Port ${config.port} is still occupied; no replacement was started.`);
  rmSync(join(directory, "running.json"), { force: true });
}

/** @param {string} directory @param {LaunchConfig} config @param {DesktopPluginSettings} [settings] */
async function start(directory, config, settings, npmCli) {
  const state = await probePort(config.port);
  if (state !== "free") throw new Error(`Port ${config.port} is occupied; refusing to launch another server.`);
  const id = randomUUID();
  const log = openSync(join(directory, "server.log"), "a", 0o600);
  let child;
  try {
    child = spawn(config.nodePath, [join(config.home, "dist/host/index.js"), ...(config.prebuilt ? ["--desktop-plugin-control"] : []), ...(settings ? [pluginSettingsFlag] : [])], {
      cwd: config.home,
      env: { ...process.env, npm_execpath: npmCli, PI_CHAT_PORT: String(config.port), PI_CHAT_CWD: config.cwd, PI_CHAT_INSTANCE_ID: id, PI_CHAT_DEV: "0", ...(config.prebuilt ? { PI_CHAT_HOST: "127.0.0.1", PI_CHAT_LOG_DIR: join(directory, "logs"), PI_CHAT_PLUGIN_CHECKOUT: config.cwd } : {}) },
      detached: true, stdio: [settings ? "pipe" : "ignore", log, log],
    });
  } finally { closeSync(log); }
  let failure;
  child.on("error", error => { failure = error; });
  child.on("exit", (code, signal) => { failure = new Error(`Server exited (${code ?? signal}).`); });
  child.unref();
  if (!child.pid) throw new Error("Could not launch Pi Chat; check server.log.");
  if (settings) {
    try {
      await new Promise((done, reject) => {
        child.stdin.once("error", reject);
        child.stdin.end(JSON.stringify(settings), error => error ? reject(error) : done(undefined));
      });
    } catch {
      child.kill("SIGTERM");
      throw new Error("Could not deliver private desktop plugin settings.");
    }
  }
  const running = { pid: child.pid, id, ...(settings ? {
    pluginSettingsRevisions: settings.revisions, pluginSettingsUnavailable: settings.unavailable,
  } : {}) };
  // Record even a starting process so a failed launch can be diagnosed/recovered.
  publish(directory, "running.json", running);
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (failure) throw new Error(`${failure.message} See ${join(directory, "server.log")}`);
    if (await ownsListener(config, running) && await probePort(config.port) === "pi-chat") return running;
    await delay(200);
  }
  // This child belongs to this helper and has not exited, so no PID adoption is involved.
  if (!failure) child.kill("SIGTERM");
  throw new Error(`Pi Chat startup timed out. See ${join(directory, "server.log")}`);
}

/** @param {LaunchConfig} config @param {string} npmCli @param {string[]} args @param {string} directory */
async function runNpm(config, npmCli, args, directory) {
  const log = openSync(join(directory, "operation.log"), "a", 0o600);
  try {
    await new Promise((done, reject) => {
      const child = spawn(config.nodePath, [npmCli, ...args], { cwd: config.home, env: process.env, stdio: ["ignore", log, log] });
      child.once("error", reject);
      child.once("exit", code => code === 0 ? done(undefined) : reject(new Error(`npm ${args.join(" ")} failed (${code}). See ${join(directory, "operation.log")}`)));
    });
  } finally { closeSync(log); }
}

/** All mutation is serialized by the helper's lock, including start and stop.
 * @param {{ directory: string, id: string, action: string, config: LaunchConfig, npmCli: string, pluginSettings?: DesktopPluginSettings }} job
 */
export async function runOperation(job) {
  const { directory, id, action } = job;
  const update = (phase, message) => publish(directory, "operation.json", { id, phase, message });
  try {
    const previous = readConfig(directory);
    const config = action === "start" || action === "replace" ? job.config : previous ?? job.config;
    if (action === "replace" && !config.prebuilt) throw new Error("Replacement requires a prebuilt server.");
    if (config.prebuilt && action !== "stop" && !existsSync(join(config.home, "dist/host/index.js"))) throw new Error("The prebuilt server is missing.");
    if (action !== "stop" && (!existsSync(config.nodePath) || !existsSync(join(config.home, "package.json")))) throw new Error("The recorded checkout or Node executable is unavailable.");
    if (action === "start") {
      const existing = await discover(directory);
      if (existing) {
        if (existing.prebuilt) rmSync(join(directory, "stopped.json"), { force: true });
        update("succeeded", `Pi Chat already runs on http://127.0.0.1:${existing.port}`);
        return;
      }
    }
    if (action === "stop") {
      update("stopping", "Stopping Pi Chat…");
      await stop(directory, config);
      if (config.prebuilt) publish(directory, "stopped.json", { stopped: true });
      update("succeeded", "Pi Chat stopped.");
      return;
    }
    // Never silently adopt/overwrite a listener belonging to another launcher.
    const running = readRunning(directory);
    if (running && alive(running.pid) && !await ownsListener(config, running)) throw new Error("Cannot verify the managed server identity; refusing replacement.");
    if ((!running || !alive(running.pid)) && await probePort(config.port) !== "free") throw new Error(`Port ${config.port} has an untracked listener; refusing replacement.`);
    if (action === "restart" && !config.prebuilt) {
      update("installing", "Restarting Pi Chat: npm ci…");
      await runNpm(config, job.npmCli, ["ci"], directory);
    }
    if (!config.prebuilt) {
      update("building", `${action === "restart" ? "Restarting" : "Starting"} Pi Chat: npm run build…`);
      await runNpm(config, job.npmCli, ["run", "build"], directory);
    }
    update("stopping", "Replacing Pi Chat; active sessions and tools will stop…");
    await stop(directory, previous ?? config);
    // Intent survives startup failure, without confusing the old child's identity.
    publish(directory, "config.json", config);
    update("starting", "Starting Pi Chat…");
    const successor = await start(directory, config, config.prebuilt ? job.pluginSettings : undefined, job.npmCli);
    if (config.prebuilt) rmSync(join(directory, "stopped.json"), { force: true });
    update("succeeded", `Pi Chat ${action === "restart" ? "restarted" : "is running"}: http://127.0.0.1:${config.port} (pid ${successor.pid})`);
  } catch (error) {
    update("failed", `Pi Chat ${action} failed: ${error.message}`);
  } finally {
    rmSync(join(directory, "lifecycle-lock"), { recursive: true, force: true });
  }
}

/** Queue an independent helper before the caller's host can shut down.
 * @param {string} directory @param {string} action @param {LaunchConfig} config @param {string} npmCli
 * @param {DesktopPluginSettings} [pluginSettings]
 */
export async function requestOperation(directory, action, config, npmCli, pluginSettings) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const lock = join(directory, "lifecycle-lock");
  try { mkdirSync(lock, { mode: 0o700 }); }
  catch (error) {
    if (error.code !== "EEXIST") throw error;
    // Serialize stale-lock recovery too: two requesters must not delete each
    // other's newly acquired lock. Normal acquisition still uses atomic mkdir.
    const recovery = join(directory, "lifecycle-recovery-lock");
    try { mkdirSync(recovery, { mode: 0o700 }); }
    catch { throw new Error("Pi Chat lifecycle lock recovery is already in progress; inspect the state directory before retrying."); }
    try {
      const owner = read(join(lock, "owner.json"));
      // Unknown ownership may be a helper being launched; never steal that lock.
      if (!owner || !Number.isSafeInteger(owner.pid) || owner.pid <= 0 || alive(owner.pid)) throw new Error("Pi Chat lifecycle lock is held; another operation may be running.");
      // A killed helper may leave npm/build children in its detached process
      // group. Do not start another build while those children are still alive.
      if (process.platform !== "win32" && alive(-owner.pid)) throw new Error("Pi Chat lifecycle lock is held by remaining build processes.");
      rmSync(lock, { recursive: true, force: true });
      try { mkdirSync(lock, { mode: 0o700 }); }
      catch { throw new Error("Pi Chat lifecycle lock was acquired by another requester."); }
    } finally { rmSync(recovery, { recursive: true, force: true }); }
  }
  const id = randomUUID();
  let child;
  try {
    publish(lock, "owner.json", { pid: process.pid });
    writeFileSync(join(directory, "operation.log"), "", { mode: 0o600 });
    publish(directory, "operation.json", { id, phase: "queued", message: `${action === "restart" ? "Restarting" : action === "stop" ? "Stopping" : "Starting"} Pi Chat…` });
    const job = { directory, id, action, config, npmCli, pluginSettings };
    child = spawn(process.execPath, [fileURLToPath(new URL("./worker.mjs", import.meta.url))], {
      detached: true, stdio: ["ignore", "ignore", "ignore", "ipc"], env: process.env,
    });
    await new Promise((done, reject) => { child.once("spawn", done); child.once("error", reject); });
    // Readiness ensures the ESM worker has installed its message listener.
    const [ready] = await once(child, "message", { signal: AbortSignal.timeout(5000) });
    if (ready !== "ready") throw new Error("Lifecycle helper did not become ready.");
    publish(lock, "owner.json", { pid: child.pid });
    // Do not disconnect or let the caller exit until the worker has received the job.
    const [[accepted]] = await Promise.all([
      once(child, "message", { signal: AbortSignal.timeout(5000) }),
      new Promise((done, reject) => child.send(job, error => error ? reject(error) : done(undefined))),
    ]);
    if (accepted !== "accepted") throw new Error("Lifecycle helper did not accept the job.");
    child.disconnect();
    child.unref();
    return id;
  } catch (error) {
    child?.kill();
    publish(directory, "operation.json", { id, phase: "failed", message: String(error) });
    rmSync(lock, { recursive: true, force: true });
    throw error;
  }
}
