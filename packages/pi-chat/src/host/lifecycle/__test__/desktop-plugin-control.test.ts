import { randomUUID } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { expect, it, vi } from "vitest";
import { forwardPluginReload, startDesktopPluginControl } from "../desktop-plugin-control.mjs";

it.skipIf(process.platform === "win32")("applies only the requested plugin revision and never records private field values", async () => {
  const instance = randomUUID();
  const directory = `/tmp/pi-chat-${instance}`;
  const apply = vi.fn(async (_id: string, _values: unknown, _rebuild: boolean) => {});
  const close = await startDesktopPluginControl(instance, { revisions: { kaneo: "old" }, values: {} }, new Set(["kaneo"]), apply);
  const receipt = () => readFile(`${directory}/receipt.json`, "utf8");
  const candidate = { revisions: { kaneo: "new" }, values: { kaneo: { apiKey: "sample-private-key" } } };
  try {
    expect((await stat(directory)).mode & 0o777).toBe(0o700);
    expect((await stat(`${directory}/receipt.json`)).mode & 0o777).toBe(0o600);
    await expect(forwardPluginReload(instance, { ...candidate, unavailable: { kaneo: "new" } })).rejects.toThrow();
    await expect(forwardPluginReload(instance, { revisions: { unrelated: "new" }, values: {} })).rejects.toThrow();
    expect(apply).not.toHaveBeenCalled();

    apply.mockRejectedValueOnce(new Error("sample-private-key"));
    await expect(forwardPluginReload(instance, candidate)).rejects.toThrow(/^Could not apply desktop plugin settings\.$/);
    expect(JSON.parse(await receipt()).pluginSettingsRevisions).toEqual({ kaneo: "old" });

    await forwardPluginReload(instance, { ...candidate, rebuild: true });
    expect(apply).toHaveBeenLastCalledWith("kaneo", candidate.values.kaneo, true);
    expect(JSON.parse(await receipt()).pluginSettingsRevisions).toEqual({ kaneo: "new" });
    expect(await receipt()).not.toContain("sample-private-key");

    await forwardPluginReload(instance, { revisions: { kaneo: "removed" }, values: {} });
    expect(apply).toHaveBeenLastCalledWith("kaneo", undefined, false);
    expect(JSON.parse(await receipt()).pluginSettingsRevisions).toEqual({ kaneo: "removed" });
  } finally { close(); }
  await expect(stat(directory)).rejects.toMatchObject({ code: "ENOENT" });
});
