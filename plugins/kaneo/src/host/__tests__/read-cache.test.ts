import { expect, it, vi } from "vitest";
import { createReadCache } from "../read-cache.js";

it("shares a pending read even on refresh and lets a later caller retry a failure", async () => {
  const cache = createReadCache<string>(15_000);
  let reject!: (reason: Error) => void;
  const load = vi.fn(() => new Promise<string>((_, fail) => { reject = fail; }));

  const first = cache.read("project", load);
  const second = cache.read("project", load, true);

  expect(first).toBe(second);
  await Promise.resolve();
  expect(load).toHaveBeenCalledOnce();
  reject(new Error("unavailable"));
  await expect(first).rejects.toThrow("unavailable");
  await expect(cache.read("project", async () => "updated")).resolves.toBe("updated");
});
