import { realpathSync } from "node:fs";

/** Match the saved catalogue's filesystem identity, including on case-insensitive
 * volumes. Pi can report a path before the transcript has been written. */
export function canonicalSessionPath(path: string): string {
  try { return realpathSync.native(path); } catch { return path; }
}
