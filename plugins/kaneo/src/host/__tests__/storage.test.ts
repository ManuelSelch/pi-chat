import { afterEach, beforeEach, expect, it } from "vitest";
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createStorage } from "../storage.js";
let root: string;
let file: string;
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), "kaneo-store-")); file = join(root, "mappings.json"); });
afterEach(async () => { await rm(root, { recursive: true, force: true }); });
it("serializes concurrent writers across host instances without losing repository mappings", async () => {
  const one = createStorage(file); const two = createStorage(file);
  await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? one : two).save(`repo-${i}`, { workspaceId: "w", projectId: `p-${i}` })));
  const persisted = JSON.parse(await readFile(file, "utf8"));
  expect(Object.keys(persisted)).toHaveLength(20);
  for (let i = 0; i < 20; i++) expect(await createStorage(file).get(`repo-${i}`)).toEqual({ workspaceId: "w", projectId: `p-${i}` });
  expect(await readdir(root)).toEqual(["mappings.json"]);
  expect((await stat(file)).mode & 0o777).toBe(0o600);
});
it("does not overwrite corrupted storage and recovers after a failed save", async () => {
  const storage = createStorage(file);
  await writeFile(file, "broken");
  await expect(storage.save("repo", { workspaceId: "w", projectId: "p" })).rejects.toMatchObject({ code: "storage" });
  expect(await readFile(file, "utf8")).toBe("broken");
  await writeFile(file, "{}");
  await storage.save("repo", { workspaceId: "w", projectId: "p" });
  expect(await storage.get("repo")).toEqual({ workspaceId: "w", projectId: "p" });
});
