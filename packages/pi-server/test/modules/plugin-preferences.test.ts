import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { PluginPreferenceStore } from "../../src/plugins/preferences.js";

let directory: string;
let path: string;
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), "plugin-preferences-")); path = join(directory, "preferences.json"); });
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

test("atomic desired-state updates survive a new store and preserve unknown IDs", async () => {
  const store = new PluginPreferenceStore(path);
  expect(await store.load()).toEqual({});
  await store.save({ removed: false });
  await Promise.all([store.save({ current: true }), store.save({ another: false })]);
  expect(await new PluginPreferenceStore(path).load()).toEqual({ removed: false, current: true, another: false });
  expect(await readdir(directory)).toEqual(["preferences.json"]);
});

test.each(["{", "[]", '{"plugin":"yes"}', '{"plugin":null}', '{"":true}'])("corrupt data is reported and never overwritten: %s", async data => {
  await writeFile(path, data);
  const store = new PluginPreferenceStore(path);
  await expect(store.load()).rejects.toThrow("Unable to read plugin preferences; existing data was not changed.");
  await expect(store.save({ current: true })).rejects.toThrow("Unable to read plugin preferences; existing data was not changed.");
  expect(await readFile(path, "utf8")).toBe(data);
});

test("a failed write does not poison later writes", async () => {
  await writeFile(path, "{}");
  const store = new PluginPreferenceStore(join(path, "nested.json"));
  await expect(store.save({ current: false })).rejects.toThrow();
  expect(await readFile(path, "utf8")).toBe("{}");
  await rm(path);
  await store.save({ current: true });
  expect(await store.load()).toEqual({ current: true });
});
