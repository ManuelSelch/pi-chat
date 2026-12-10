import express, { type ErrorRequestHandler, type RequestHandler } from "express";
import { z } from "zod";
import type { FileLogger } from "./file-logger.js";

export const DEFAULT_SLOW_REQUEST_MS = 2_000;
export const DEFAULT_EVENT_LOOP_STALL_MS = 500;
const MAX_CLIENT_EVENTS = 50;
const MAX_CLIENT_BODY = "64kb";
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Logs when timers fire late: the event loop was blocked for that long. */
export function monitorEventLoop(logger: FileLogger, stallMs = DEFAULT_EVENT_LOOP_STALL_MS): () => void {
  const intervalMs = Math.max(10, Math.min(100, Math.floor(stallMs / 2)));
  let last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now(); const lag = now - last - intervalMs; last = now;
    if (lag >= stallMs) logger.warn("eventloop.stall", { durationMs: Math.round(lag) });
  }, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}

const name = z.string().min(1).max(128);
const visibility = z.enum(["visible", "hidden"]);
const clientEventSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("requestTimeout"), requestId: name, method: name, contractId: name.optional(), pluginMethod: name.optional(),
    timeoutMs: z.number().int().nonnegative(), visibility }),
  z.strictObject({ kind: z.literal("mainThreadStall"), durationMs: z.number().nonnegative().finite(), visibility }),
]);
const clientReportSchema = z.strictObject({ events: z.array(clientEventSchema).max(MAX_CLIENT_EVENTS) });

/** Browser origins on this machine only; native clients send no Origin. */
function loopbackOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  try { const url = new URL(origin); return ["http:", "https:"].includes(url.protocol) && LOOPBACK_HOSTS.has(url.hostname); }
  catch { return false; }
}

/** Browsers post plain text so cross-port development pages need no CORS preflight. */
export function clientDiagnosticsRoute(logger: FileLogger | undefined): (RequestHandler | ErrorRequestHandler)[] {
  const rejectBody: ErrorRequestHandler = (error: { status?: number }, _request, response, _next) => { response.sendStatus(error.status === 413 ? 413 : 400); };
  const record: RequestHandler = (request, response) => {
    if (!loopbackOrigin(request.headers.origin)) { response.sendStatus(403); return; }
    let report: z.infer<typeof clientReportSchema>;
    try { report = clientReportSchema.parse(JSON.parse(typeof request.body === "string" ? request.body : "")); }
    catch { response.sendStatus(400); return; }
    for (const { kind, ...fields } of report.events)
      logger?.warn(kind === "requestTimeout" ? "client.request_timeout" : "client.main_thread_stall", fields);
    response.sendStatus(204);
  };
  return [express.text({ type: () => true, limit: MAX_CLIENT_BODY }), record, rejectBody];
}
