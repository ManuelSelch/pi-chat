function parseBrowserOrigin(input: string): URL | undefined {
  try {
    const url = new URL(input);
    if (!["http:", "https:"].includes(url.protocol) || url.hostname.includes("*") || input !== url.origin) return;
    return url;
  } catch { return; }
}

export function validatedBrowserOrigins(origins: readonly string[]): ReadonlySet<string> {
  const validated = new Set<string>();
  for (const origin of origins) {
    const url = parseBrowserOrigin(origin);
    if (!url) throw new Error("Invalid browser origin. Use an exact http(s) origin, without a path or trailing slash.");
    validated.add(url.origin);
  }
  return validated;
}

/** Origin validation is not authentication; the listener stays private. */
export function allowsBrowserOrigin(origin: string | undefined, host: string | undefined, allowedOrigins: ReadonlySet<string>): boolean {
  if (origin === undefined) return true; // Native/CLI clients do not send browser Origin.
  const url = parseBrowserOrigin(origin);
  return !!url && (url.host.toLowerCase() === host?.toLowerCase() || allowedOrigins.has(url.origin));
}
