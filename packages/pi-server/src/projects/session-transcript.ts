import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createInterface } from "node:readline";
import type { PersistedSessionRecord, SessionNameInfo } from "./catalogue-types.js";

/** One transcript parse result: the catalogue listing record plus name/provenance. */
export interface ParsedSession {
  record: PersistedSessionRecord;
  name: SessionNameInfo;
}

export function readLatestSessionNameInfo(path: string): Promise<SessionNameInfo> {
  return scanSessionNameInfo(path).catch(() => ({ source: "none" }));
}

/** Latest durable session name, independent of a valid session header. */
export async function scanSessionNameInfo(path: string): Promise<SessionNameInfo> {
  let latest: SessionNameInfo = { source: "none" };
  for await (const entry of readEntries(path)) {
    if (entry.type !== "session_info") continue;
    const name = typeof entry.name === "string" ? entry.name.trim() : "";
    latest = name ? { name, source: entry.autoTitle === true ? "auto" : "manual" } : { source: "none" };
  }
  return latest;
}

/**
 * Single-pass reader matching the SDK listing fields the catalogue exposes.
 * The first parseable entry must be the session header, otherwise the file is
 * not a session and callers must omit it. Returns `null` for such files.
 */
export async function scanSessionFile(path: string): Promise<ParsedSession | null> {
  const stats = await stat(path);
  let header: Entry | undefined;
  let name: SessionNameInfo = { source: "none" };
  let messageCount = 0;
  let firstMessage = "";
  let lastActivityTime: number | undefined;
  for await (const entry of readEntries(path)) {
    if (!header) {
      if (entry.type !== "session") return null;
      header = entry;
      continue;
    }
    if (entry.type === "session_info") {
      const text = typeof entry.name === "string" ? entry.name.trim() : "";
      name = text ? { name: text, source: entry.autoTitle === true ? "auto" : "manual" } : { source: "none" };
      continue;
    }
    if (entry.type !== "message") continue;
    messageCount++;
    const activity = messageActivityTime(entry);
    if (typeof activity === "number") lastActivityTime = Math.max(lastActivityTime ?? 0, activity);
    const message = entry.message;
    if (!isMessageWithContent(message)) continue;
    if (message.role !== "user" && message.role !== "assistant") continue;
    const text = extractTextContent(message);
    if (!text) continue;
    if (!firstMessage && message.role === "user") firstMessage = text;
  }
  if (!header) return null;
  const headerTime = typeof header.timestamp === "string" ? new Date(header.timestamp).getTime() : Number.NaN;
  const modified = typeof lastActivityTime === "number" && lastActivityTime > 0
    ? new Date(lastActivityTime)
    : !Number.isNaN(headerTime) ? new Date(headerTime) : stats.mtime;
  return {
    record: {
      path,
      id: typeof header.id === "string" ? header.id : "",
      cwd: typeof header.cwd === "string" ? header.cwd : "",
      modified,
      created: typeof header.timestamp === "string" || typeof header.timestamp === "number" ? new Date(header.timestamp) : new Date(Number.NaN),
      messageCount,
      firstMessage: firstMessage || "(no messages)",
    },
    name,
  };
}

type Entry = Record<string, unknown>;
interface MessageWithContent { role: string; content: unknown }

async function* readEntries(path: string): AsyncGenerator<Entry> {
  const lines = createInterface({ input: createReadStream(path, { encoding: "utf8" }), crlfDelay: Infinity });
  for await (const line of lines) {
    let entry: unknown;
    try { entry = JSON.parse(line); }
    catch { continue; }
    if (entry && typeof entry === "object") yield entry as Entry;
  }
}

function isMessageWithContent(message: unknown): message is MessageWithContent {
  return typeof message === "object" && message !== null && typeof (message as { role?: unknown }).role === "string" && "content" in message;
}

function extractTextContent(message: MessageWithContent): string {
  if (typeof message.content === "string") return message.content;
  if (!Array.isArray(message.content)) return "";
  return message.content
    .filter((block): block is { type: string; text: string } => typeof block === "object" && block !== null
      && (block as { type?: unknown }).type === "text" && typeof (block as { text?: unknown }).text === "string")
    .map(block => block.text)
    .join(" ");
}

function messageActivityTime(entry: Entry): number | undefined {
  const message = entry.message;
  if (!isMessageWithContent(message)) return undefined;
  if (message.role !== "user" && message.role !== "assistant") return undefined;
  const timestamp = (message as { timestamp?: unknown }).timestamp;
  if (typeof timestamp === "number") return timestamp;
  const t = typeof entry.timestamp === "string" || typeof entry.timestamp === "number" ? new Date(entry.timestamp).getTime() : Number.NaN;
  return Number.isNaN(t) ? undefined : t;
}
