export const pluginSettingsFlag = "--desktop-plugin-settings";
const limit = 1024 * 1024;

/** @typedef {{ revisions: Record<string, string>, values: Record<string, Record<string, string | boolean>>, unavailable?: Record<string, string>, rebuild?: boolean }} DesktopPluginSettings */
const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
const pluginId = id => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);

/** @returns {Promise<DesktopPluginSettings>} */
export async function readPluginSettings(input = process.stdin) {
  // Do not surface parse exceptions: Node can include input contents in them.
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of input) {
      size += chunk.length;
      if (size > limit) throw new Error();
      chunks.push(chunk);
    }
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!record(data?.revisions) || !record(data?.values)) throw new Error();
    const { revisions, values, unavailable, rebuild } = data;
    if (unavailable !== undefined && !record(unavailable)) throw new Error();
    if (rebuild !== undefined && typeof rebuild !== "boolean") throw new Error();
    for (const [id, revision] of [...Object.entries(revisions), ...Object.entries(unavailable ?? {})]) {
      if (!pluginId(id) || typeof revision !== "string" || !/^[a-zA-Z0-9-]{1,48}$/.test(revision)) throw new Error();
    }
    for (const [id, fields] of Object.entries(values)) {
      if (!pluginId(id) || !Object.hasOwn(revisions, id) || !record(fields)) throw new Error();
      for (const [key, value] of Object.entries(fields)) {
        if (!/^[a-z][a-zA-Z0-9]{0,47}$/.test(key) || !["string", "boolean"].includes(typeof value)) throw new Error();
      }
    }
    return { revisions, values, unavailable, ...(rebuild !== undefined && { rebuild }) };
  } catch { throw new Error("Could not read private desktop plugin settings."); }
}
