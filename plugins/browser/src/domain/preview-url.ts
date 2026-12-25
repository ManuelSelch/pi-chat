/** Managed preview URLs are loopback on the execution host, not on the browser. */
export function canEmbedManagedPreviews(endpoint: string | undefined, workspaceHost: string): boolean {
  return !endpoint || URL.parse(endpoint)?.host === workspaceHost;
}

/** Only explicit HTTP(S) preview destinations are accepted. */
export function previewUrl(input: string, applicationOrigin: string): string {
  const invalid = "Enter a full http:// or https:// preview URL.";
  const value = input.trim();
  if (!/^https?:\/\//i.test(value)) throw new Error(invalid);
  let url: URL;
  try { url = new URL(value); }
  catch { throw new Error(invalid); }
  if (url.username || url.password) throw new Error("Preview URLs must not contain credentials.");
  if (url.origin === applicationOrigin) throw new Error("Use a preview on a different origin from Pi Chat.");
  return url.href;
}
