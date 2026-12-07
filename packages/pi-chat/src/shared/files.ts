export { filePathSchema, fileOpenErrorCodeSchema, fileOpenResultSchema } from "@manuelselch/pi-sdk/protocol";
export type { FileOpenErrorCode, FileOpenResult } from "@manuelselch/pi-sdk/protocol";
import { filePathSchema } from "@manuelselch/pi-sdk/protocol";

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/;
const URL_SCHEME = /^[a-z][a-z\d+.-]*:/i;

/** Keep fragment parsing separate from decoding: %23 is part of a filename. */
export function localFileTargetFromHref(href: string): {path: string; line?: number; endLine?: number} | undefined {
  const path = localPathFromHref(href);
  if (!path) return undefined;
  const fragment = href.includes("#") ? href.slice(href.indexOf("#") + 1) : "";
  if (!/^L\d/i.test(fragment)) return {path};
  const match = /^L(\d+)(?:-L?(\d+))?$/i.exec(fragment);
  if (!match) return undefined;
  const line = Number(match[1]);
  const endLine = match[2] ? Number(match[2]) : undefined;
  if (!Number.isSafeInteger(line) || line < 1 || (endLine !== undefined && (!Number.isSafeInteger(endLine) || endLine < line))) return undefined;
  return {path, line, ...(endLine !== undefined ? {endLine} : {})};
}

/** Decode a Markdown destination once; wire paths are already extracted. */
export function localPathFromHref(href: string): string | undefined {
  if (CONTROL_CHARACTERS.test(href) || /^[\\/]{2}/.test(href)) return undefined;
  let encodedPath: string;
  if (/^file:/i.test(href)) {
    if (href.includes("\\")) return undefined;
    try {
      const url = new URL(href);
      if ((url.hostname && url.hostname !== "localhost") || url.username || url.password || url.port) return undefined;
      encodedPath = url.pathname;
    } catch { return undefined; }
  } else {
    if (URL_SCHEME.test(href)) return undefined;
    encodedPath = href.split(/[?#]/, 1)[0]!;
  }
  try {
    const path = decodeURIComponent(encodedPath);
    return filePathSchema.safeParse(path).success ? path : undefined;
  } catch { return undefined; }
}
